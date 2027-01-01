import AdminHeader from "@/components/Admin/AdminHeader";
import CSVLoader from "@/components/Admin/CSVLoader";
import ScreenNav from "@/components/Admin/ScreenNav";
import SetupPanel from "@/components/Admin/SetupPanel";
import Sidebar from "@/components/Admin/Sidebar";
import FinalRoundStage from "@/components/Admin/Stage/FinalRoundStage";
import NoGameStage from "@/components/Admin/Stage/NoGameStage";
import RoundStage from "@/components/Admin/Stage/RoundStage";
import TitleStage from "@/components/Admin/Stage/TitleStage";
import { ERROR_CODES } from "@/i18n/errorCodes";
import { normalizeLanguage } from "@/i18n/languages";
import { Game, WSAction, WSEvent } from "@/types/game";
import { useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { GameContext } from "../pages";

/** How long to wait for the answer to a change before trusting the server again. */
const CHANGE_TIMEOUT_MS = 3000;

interface AdminPageProps {
  ws: React.RefObject<WebSocket>;
  game: Game;
  setGame: React.Dispatch<React.SetStateAction<Game | null>>;
  room: string;
  quitGame: () => void;
  playerId: string | null;
  hostPassword: string;
}

export default function AdminPage({ ws, game, setGame, room, quitGame, playerId }: AdminPageProps) {
  const { i18n, t } = useTranslation();

  const { hostPassword } = useContext(GameContext);

  const [pointsGiven, setPointsGiven] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [timerValue, setTimerValue] = useState(0);
  const [gameSelector, setGameSelector] = useState<string[]>([]);
  const [imageUploaded, setImageUploaded] = useState<File | null>(null);
  const [timerStarted, setTimerStarted] = useState(false);
  const [timerCompleted, setTimerCompleted] = useState(false);
  const [titleMusicPlaying, setTitleMusicPlaying] = useState(false);
  const [csvFileUpload, setCsvFileUpload] = useState<File | null>(null);
  const [csvFileUploadText, setCsvFileUploadText] = useState("");
  const refreshCounterRef = useRef(0);
  const lastChange = useRef({ id: "", sentAt: 0 });

  function send(data: WSEvent) {
    console.debug("Sending", data);
    if (data.action === "set_timer" && typeof data.data === "number") {
      setTimerValue(data.data);
    }
    if (data.action === "data") {
      lastChange.current = { id: Math.random().toString(36).slice(2), sentAt: Date.now() };
      data = { ...data, change: lastChange.current.id };
    }
    ws.current.send(JSON.stringify({ ...data, room, id: playerId, hostPassword: hostPassword }));
  }

  function updateGame(mutate: (game: Game) => void) {
    const nextGame = structuredClone(game);
    mutate(nextGame);
    setGame(nextGame);
    send({ action: "data", data: nextGame });
  }

  const handleMessage = (evt: MessageEvent) => {
    const received_msg = evt.data;
    const json: WSEvent = JSON.parse(received_msg);
    if (json.action === "data") {
      // Until the answer to our latest change is here, anything else is older and would undo it on this screen.
      const { id, sentAt } = lastChange.current;
      if (id && json.change !== id && Date.now() - sentAt < CHANGE_TIMEOUT_MS) return;
      lastChange.current.id = "";
      setGame(json.data);
    } else if (json.action === "change_lang") {
      console.debug("Language Change", json.data);
      if (json.games != null) {
        setGameSelector(json.games);
      } else {
        setGameSelector([]);
      }
    } else if (json.action === "error" && json.code) {
      console.error(json.code);
      toast.error(t(json.code, { message: json.message }));
    } else if (json.action === WSAction.PLAY_TITLE_MUSIC) {
      setTitleMusicPlaying(true);
    } else if (json.action === WSAction.PAUSE_TITLE_MUSIC) {
      setTitleMusicPlaying(false);
    } else if (json.action === WSAction.TITLE_MUSIC_PLAYBACK_ERROR) {
      setTitleMusicPlaying(false);
      toast.error(t(ERROR_CODES.TITLE_MUSIC_PLAYBACK_ERROR));
    } else if (json.action === "timer_complete") {
      setTimerStarted(false);
      setTimerCompleted(true);
      setTimerValue(0);
    } else {
      console.debug("did not expect admin: ", json);
    }
  };

  useEffect(() => {
    const retryInterval = setInterval(() => {
      if (ws.current.readyState !== 1) {
        refreshCounterRef.current++;
        const remainingSeconds = Math.max(0, 5 - refreshCounterRef.current);
        toast.error(t(ERROR_CODES.CONNECTION_LOST, { message: `${remainingSeconds}` }));
        if (refreshCounterRef.current >= 5) {
          console.debug("admin reload()");
          clearInterval(retryInterval);
          location.reload();
        }
      } else {
        refreshCounterRef.current = 0;
      }
    }, 1000);

    ws.current.addEventListener("message", handleMessage);
    send({ action: "change_lang", data: normalizeLanguage(i18n.resolvedLanguage ?? i18n.language) });
    return () => {
      clearInterval(retryInterval);
      ws.current.removeEventListener("message", handleMessage);
    };
  }, [i18n.language]);

  // Mirror the countdown that runs on the game window so the host can see it.
  useEffect(() => {
    if (!timerStarted) return;
    const interval = setInterval(() => {
      setTimerValue((value) => Math.max(0, value - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [timerStarted]);

  useEffect(() => {
    if (!game.is_final_round || timerStarted || !game.final_round_timers) return;
    setTimerValue(game.final_round_timers[game.is_final_second ? 1 : 0]);
  }, [game.is_final_round, game.is_final_second]);

  if (game.teams == null) {
    return (
      <div>
        <p>{t("loading")}</p>
      </div>
    );
  }

  const controls = { game, setGame, send, updateGame };

  let stage;
  if (game.rounds == null) {
    stage = (
      <NoGameStage
        gameSelector={gameSelector}
        send={send}
        setCsvFileUpload={setCsvFileUpload}
        setCsvFileUploadText={setCsvFileUploadText}
      />
    );
  } else if (game.title) {
    stage = <TitleStage game={game} room={room} hostPassword={hostPassword} />;
  } else if (game.is_final_round) {
    stage = (
      <FinalRoundStage
        {...controls}
        timerStarted={timerStarted}
        timerCompleted={timerCompleted}
        timerValue={timerValue}
        setTimerStarted={setTimerStarted}
        setTimerCompleted={setTimerCompleted}
      />
    );
  } else {
    stage = <RoundStage {...controls} pointsGiven={pointsGiven} setPointsGiven={setPointsGiven} />;
  }

  return (
    <div className="flex flex-col gap-4 p-3 md:p-4">
      <AdminHeader
        room={room}
        setupOpen={setupOpen}
        onToggleSetup={() => setSetupOpen((open) => !open)}
        quitGame={quitGame}
      />

      {setupOpen && (
        <SetupPanel
          game={game}
          setGame={setGame}
          send={send}
          room={room}
          hostPassword={hostPassword}
          gameSelector={gameSelector}
          setCsvFileUpload={setCsvFileUpload}
          setCsvFileUploadText={setCsvFileUploadText}
          imageUploaded={imageUploaded}
          setImageUploaded={setImageUploaded}
          onClose={() => setSetupOpen(false)}
        />
      )}

      {game.rounds != null && <ScreenNav {...controls} resetPointsGiven={() => setPointsGiven(false)} />}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <section
          id="adminStage"
          aria-label="Game controls"
          className="min-w-0 rounded-2xl border-2 border-secondary-500 bg-secondary-200 p-4 shadow-sm"
        >
          {stage}
        </section>
        <Sidebar
          game={game}
          setGame={setGame}
          send={send}
          ws={ws}
          room={room}
          titleMusicPlaying={titleMusicPlaying}
          setTitleMusicPlaying={setTitleMusicPlaying}
        />
      </div>

      {/* Modal over whole admin page */}
      {csvFileUpload && (
        <CSVLoader
          csvFileUpload={csvFileUpload}
          setCsvFileUpload={setCsvFileUpload}
          csvFileUploadText={csvFileUploadText}
          send={send}
        />
      )}
    </div>
  );
}
