import AvatarPicker from "@/components/Avatar/AvatarPicker";
import PlayerAvatar from "@/components/Avatar/PlayerAvatar";
import FinalPage from "@/components/FinalPage";
import QuestionBoard from "@/components/QuestionBoard";
import Round from "@/components/Round";
import ScaleToFit from "@/components/ScaleToFit";
import StrikeOverlay from "@/components/StrikeOverlay";
import TeamName from "@/components/TeamName";
import TitleLogo from "@/components/TitleLogo";
import { ERROR_CODES } from "@/i18n/errorCodes";
import { avatarsEnabled } from "@/lib/avatars";
import { getTeamDisplayName } from "@/lib/utils";
import { Avatar, Game, WSAction, WSEvent } from "@/types/game";
// @ts-expect-error cookie-cutter is not typed
import cookieCutter from "cookie-cutter";
import { Check, EyeOff, Pencil } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

let timerInterval: NodeJS.Timeout | null = null;

interface BuzzerPageProps {
  ws: React.RefObject<WebSocket>;
  game: Game;
  id: string;
  setGame: (game: Game | null) => void;
  room: string;
  setTeam: (team: number | null) => void;
  team: number | null;
}

export default function BuzzerPage({ ws, game, id, setGame, room, setTeam, team }: BuzzerPageProps) {
  const { i18n, t } = useTranslation();
  const [buzzed, setBuzzed] = useState(false);
  const [timer, setTimer] = useState(0);
  const [showMistake, setShowMistake] = useState<number | null>(null);
  const [editingAvatar, setEditingAvatar] = useState(false);
  const refreshCounterRef = useRef(0);
  const mistakeTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const send = function (data: WSEvent) {
    data.room = room;
    data.id = id;
    ws.current.send(JSON.stringify(data));
  };

  const setAvatar = (avatar: Avatar) => {
    send({ action: WSAction.SET_AVATAR, avatar });
  };

  const playBuzzerSound = () => {
    const audio = new Audio("buzzer.wav");
    audio.play().catch((error) => {
      console.warn("Error playing buzzer sound:", error);
    });
  };

  useEffect(() => {
    cookieCutter.set("session", `${room}:${id}:0`);
    const retryInterval = setInterval(() => {
      if (ws.current.readyState !== 1) {
        refreshCounterRef.current++;
        const remainingSeconds = Math.max(0, 5 - refreshCounterRef.current);
        toast.error(t(ERROR_CODES.CONNECTION_LOST, { message: `${remainingSeconds}` }));
        if (refreshCounterRef.current >= 5) {
          console.debug("buzzer reload()");
          clearInterval(retryInterval);
          location.reload();
        }
      } else {
        refreshCounterRef.current = 0;
      }
    }, 1000);

    ws.current.addEventListener("message", (evt) => {
      const received_msg = evt.data;
      const json: WSEvent = JSON.parse(received_msg);
      if (json.action === "ping") {
        // server gets the average latency periodically
        console.debug(id);
        send({ action: "pong", id: id });
      } else if (json.action === "mistake" || json.action === "show_mistake") {
        const audio = new Audio("wrong.mp3");
        audio.play();
        if (mistakeTimeoutRef.current) clearTimeout(mistakeTimeoutRef.current);
        setShowMistake(typeof json.data === "number" ? json.data : 1);
        mistakeTimeoutRef.current = setTimeout(() => {
          setShowMistake(null);
        }, 1000);
      } else if (json.action === "quit") {
        setGame(null);
        setTeam(null);
        location.reload();
      } else if (json.action === "set_timer") {
        setTimer(json.data);
      } else if (json.action === "stop_timer") {
        if (timerInterval) {
          clearInterval(timerInterval);
        }
      } else if (json.action === "start_timer") {
        let limit = json.data;
        timerInterval = setInterval(() => {
          if (limit > 0) {
            limit = limit - 1;
            setTimer(limit);
          } else {
            if (timerInterval) {
              clearInterval(timerInterval);
            }
            setTimer(json.data);
          }
        }, 1000);
      } else if (json.action === "data") {
        if (json.data.title_text === "Change Me") {
          json.data.title_text = t("Change Me");
        }
        setGame(json.data);
      } else if (json.action === "buzzed") {
        setBuzzed(true);
      } else if (json.action === "clearbuzzers") {
        setBuzzed(false);
      } else if (json.action === "change_lang") {
        console.debug("Language Change", json.data);
        i18n.changeLanguage(json.data);
      } else if (json.action === "registered") {
        console.debug(id);
        send({ action: "pong", id: id });
      } else {
        console.debug("didnt expect action in buzzer: ", json);
      }
    });

    return () => {
      clearInterval(retryInterval);
      if (mistakeTimeoutRef.current) clearTimeout(mistakeTimeoutRef.current);
    };
  }, []);

  if (!id) {
    console.error("id is null in BuzzerPage");
    return <div></div>;
  }
  const currentPlayer = game.registeredPlayers[id];
  const showAvatars = avatarsEnabled(game);
  if (currentPlayer?.hidden)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center text-foreground">
        <EyeOff />
        <h1 id="playerBlindFoldedText">{t("You have been blindfolded...")}</h1>
      </div>
    );
  if (game.teams != null) {
    return (
      <>
        <StrikeOverlay count={showMistake} />
        <div className="relative z-50 flex w-full flex-row items-center justify-between gap-3">
          {showAvatars && currentPlayer?.team != null ? (
            <button
              id="editAvatarButton"
              title={t("Change avatar")}
              aria-label={t("Change avatar")}
              aria-expanded={editingAvatar}
              className={`flex min-w-0 flex-row items-center gap-2 rounded-full border-2 bg-secondary-300 py-1 pl-1 pr-3 shadow-md hover:shadow-lg ${
                editingAvatar ? "border-sky-600" : "border-transparent"
              }`}
              onClick={() => setEditingAvatar(!editingAvatar)}
            >
              <PlayerAvatar avatar={currentPlayer.avatar} size={36} />
              <span className="min-w-0 truncate font-bold text-foreground">
                {editingAvatar ? t("Done") : currentPlayer.name}
              </span>
              {editingAvatar ? (
                <Check className="size-4 shrink-0 text-foreground" aria-hidden />
              ) : (
                <Pencil className="size-4 shrink-0 text-foreground" aria-hidden />
              )}
            </button>
          ) : (
            <div />
          )}
          <button
            id="quitButton"
            className="text-1xl w-24 shrink-0 rounded-lg bg-secondary-900 p-2 font-bold uppercase shadow-md hover:bg-secondary-300"
            onClick={() => {
              send({ action: "quit" });
            }}
          >
            {t("quit")}
          </button>
        </div>
        {id in game.registeredPlayers && game.registeredPlayers[id].team !== null ? (
          <>
            {showAvatars && editingAvatar && (
              <AvatarPicker name={currentPlayer.name} avatar={currentPlayer.avatar} onChange={setAvatar} />
            )}
            {!game.title && !game.is_final_round ? (
              <div className="flex flex-col space-y-5">
                <ScaleToFit>
                  <div className="flex flex-col items-center gap-3">
                    <Round game={game} />
                    <QuestionBoard round={game.rounds[game.round]} />
                  </div>
                </ScaleToFit>

                {/* Buzzer Section TODO replace with function*/}
                <div className="w-full text-center">
                  {buzzed || game.buzzed.map((a) => a.id).includes(id) ? (
                    <Image
                      className="inline-block w-1/2"
                      id="buzzerButtonPressed"
                      width={500}
                      height={200}
                      alt="Buzzer Button"
                      src="/buzzed.svg"
                    />
                  ) : (
                    <Image
                      id="buzzerButton"
                      width={500}
                      height={200}
                      className="inline-block w-1/2 cursor-pointer"
                      onClick={() => {
                        send({ action: "buzz", id: id });
                        // Play sound based on settings
                        if (game.settings.player_buzzer_sound) {
                          if (!game.settings.first_buzzer_sound_only || game.buzzed.length === 0) {
                            playBuzzerSound();
                          }
                        }
                      }}
                      src="/buzz.svg"
                      alt="Buzzer Button Pressed"
                    />
                  )}
                  <p className="p-2 italic text-secondary-900">{t("buzzer is reset between rounds")}</p>
                </div>
                {/* END Buzzer Section TODO replace with function*/}
                <div className="flex w-full justify-around">
                  <div className="w-2/5">
                    <TeamName game={game} team={0} />
                  </div>
                  <div className="w-2/5">
                    <TeamName game={game} team={1} />
                  </div>
                </div>
                <div className="w-full grow space-y-2 rounded border-4 text-center">
                  <div className="flex flex-col">
                    {game.buzzed.map((x, i) => {
                      const player = game.registeredPlayers[x.id];
                      const teamIndex = player?.team;

                      let teamName = t("Team not found");
                      if (teamIndex != null) {
                        teamName = game.teams[teamIndex].name;
                      }

                      return (
                        <div
                          key={`buzzer-${x.id}-${i}`}
                          className="text-1xl flex flex-row space-x-2 md:text-2xl lg:text-2xl"
                        >
                          <div className="flex grow flex-row items-center gap-2">
                            {showAvatars && <PlayerAvatar avatar={player?.avatar} size={28} />}
                            <p id={`buzzedList${i}Name`} className="w-20 truncate text-left text-foreground">
                              {t("number", { count: i + 1 })}. {player?.name}
                            </p>
                          </div>
                          <div className="grow">
                            <p id={`buzzedList${i}TeamName`} className="w-20 truncate text-left text-foreground">
                              {teamName}
                            </p>
                          </div>
                          <div className="grow">
                            <p id={`buzzedList${i}Time`} className="w-20 truncate text-left text-foreground">
                              {t("number", {
                                count: Number((((x.time - game.tick) / 1000) % 60).toFixed(2)),
                              })}{" "}
                              {t("second")}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {game.is_final_round ? (
                  <div>
                    <FinalPage game={game} timer={timer} />
                  </div>
                ) : (
                  <div
                    id="waitingForHost"
                    className={`flex flex-col justify-center ${
                      showAvatars && editingAvatar ? "py-6" : "min-h-[calc(100dvh-7rem)]"
                    }`}
                  >
                    {game.settings.logo_url ? (
                      <div className="relative mx-auto aspect-[16/9] max-h-[40vh] w-full max-w-md">
                        <Image
                          fill
                          style={{ objectFit: "contain" }}
                          src={`${game.settings.logo_url}?v=${Date.now()}`}
                          alt="Game logo"
                          priority
                          unoptimized
                        />
                      </div>
                    ) : (
                      <div className="mx-auto mt-16 w-3/4 max-w-md">
                        <TitleLogo insert={game.title_text} />
                      </div>
                    )}
                    <p id="waitingForHostText" className="pt-8 text-center text-3xl text-foreground">
                      {t("Waiting for host to start")}
                    </p>
                  </div>
                )}
              </>
            )}
          </>
        ) : (
          <>
            <div className="flex flex-col gap-6 pb-8">
              {game.settings.logo_url ? (
                <div className="relative mx-auto aspect-[16/9] max-h-[20vh] w-full max-w-xs">
                  <Image
                    id="titleLogoUserUploaded"
                    fill
                    style={{ objectFit: "contain" }}
                    src={`${game.settings.logo_url}?v=${Date.now()}`}
                    alt="Game logo"
                    priority
                    unoptimized
                  />
                </div>
              ) : (
                <div className="mx-auto mt-12 w-2/3 max-w-xs">
                  <TitleLogo insert={game.title_text} />
                </div>
              )}

              {showAvatars && currentPlayer && (
                <AvatarPicker name={currentPlayer.name} avatar={currentPlayer.avatar} onChange={setAvatar} />
              )}

              <div className="flex flex-col gap-3">
                <h1 className="text-center text-2xl capitalize text-foreground">
                  {team != null ? getTeamDisplayName(game.teams[team].name, team, t) : t("pick your team")}
                </h1>
                <div className="grid grid-cols-2 gap-3">
                  {[0, 1].map((teamIndex) => (
                    <button
                      key={teamIndex}
                      id={`joinTeam${teamIndex + 1}`}
                      aria-pressed={team === teamIndex}
                      className={`rounded-lg bg-primary-200 p-4 text-lg hover:shadow-md ${
                        team === teamIndex ? "font-bold ring-4 ring-sky-600" : ""
                      }`}
                      onClick={() => setTeam(teamIndex)}
                    >
                      {getTeamDisplayName(game.teams[teamIndex].name, teamIndex, t)}
                    </button>
                  ))}
                </div>
                <button
                  id="registerBuzzerButton"
                  disabled={team === null}
                  className={`w-full rounded-lg bg-success-200 py-5 text-xl font-bold uppercase hover:shadow-md ${
                    team === null ? "cursor-not-allowed opacity-50 hover:shadow-none" : ""
                  }`}
                  onClick={() => {
                    if (team != null) {
                      send({ action: "registerbuzz", team: team });
                    }
                  }}
                >
                  {t("play")}
                </button>
              </div>

              <div className="flex flex-row justify-center gap-3 border-t pt-6">
                <Link href="/game">
                  <button
                    id="openGameWindowButton"
                    className="rounded-md bg-secondary-300 px-4 py-2 text-sm hover:shadow-md"
                    onClick={() => {
                      send({ action: "registerspectator" });
                    }}
                  >
                    {t("Open Game Window")}
                  </button>
                </Link>
                <Link href={`/buzzers?room=${game.room}`}>
                  <button
                    id="hostBuzzersWindowButton"
                    className="rounded-md bg-secondary-300 px-4 py-2 text-sm hover:shadow-md"
                    onClick={() => {
                      send({ action: "registerspectator" });
                    }}
                  >
                    {t("Host Buzzers")}
                  </button>
                </Link>
              </div>
            </div>
          </>
        )}
      </>
    );
  }
  return (
    <div>
      <p id="loadingText" className="text-foreground">
        {t("loading")}
      </p>
    </div>
  );
}
