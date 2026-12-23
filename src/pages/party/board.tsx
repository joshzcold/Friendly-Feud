import { GameBoard } from "@/components/party/GameStage";
import css from "@/components/party/party.module.css";
import PartyLogo from "@/components/party/PartyLogo";
import Scoreboard from "@/components/party/Scoreboard";
import ScaleToFit from "@/components/ScaleToFit";
import StrikeOverlay from "@/components/StrikeOverlay";
import RoomCode from "@/components/Title/RoomCode";
import { partyGames } from "@/lib/party/games";
import { useParty } from "@/lib/party/useParty";
import { useTheme } from "next-themes";
import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

const sounds: Record<string, string> = {
  right: "/good-answer.mp3",
  win: "/good-answer.mp3",
  wrong: "/wrong.mp3",
  buzz: "/buzzer.wav",
  motherlode: "/fm-answer-reveal.mp3",
  lock: "/fm-answer-reveal.mp3",
};

const MAX_SIDE_PLAYERS = 6;
const STRIKE_MS = 1000;

export default function PartyBoardPage() {
  const { t } = useTranslation();
  const { query } = useRouter();
  const { state, connected, enter } = useParty();
  const room = typeof query.room === "string" ? query.room : "";
  const { theme } = useTheme();
  const [strike, setStrike] = useState(false);
  const lastCue = useRef<number | null>(null);

  useEffect(() => {
    if (room) enter({ action: "watch_room", room });
  }, [room, enter]);

  useEffect(() => {
    if (!state) return;
    const { seq, name } = state.cue;
    if (lastCue.current !== null && lastCue.current !== seq && sounds[name]) {
      // Browsers block audio until the window has been clicked once.
      new Audio(sounds[name]).play().catch(() => {});
      if (name === "wrong") setStrike(true);
    }
    lastCue.current = seq;
  }, [state]);

  useEffect(() => {
    if (!strike) return;
    const timer = setTimeout(() => setStrike(false), STRIKE_MS);
    return () => clearTimeout(timer);
  }, [strike]);

  const title = t(partyGames.find((game) => game.id === state?.game)?.title ?? "");
  const players = state?.players ?? [];
  const showTitle =
    state &&
    (state.view.phase === "ready" || (state.game === "quarry" && state.view.phase === "board" && !players.length));
  const sides = players.length > 0 && players.length <= MAX_SIDE_PLAYERS;
  const stage = state && <GameBoard key={state.game} state={state} move={() => {}} />;

  return (
    <main className={`${theme ?? "default"} game-screen ${css.page}`}>
      <Head>
        <title>{t("Party games")}</title>
      </Head>
      {!connected && <p className={css.offline}>{t("Reconnecting")}</p>}
      <StrikeOverlay count={strike ? 1 : null} />
      {!state && <p className="p-8 text-center text-3xl text-foreground">{t("This window needs an open room")}</p>}
      {state && showTitle && (
        <div className="title-page-background flex h-screen flex-col items-center justify-center gap-[3vh] overflow-y-auto bg-gradient-to-t from-primary-900 via-primary-200 to-primary-900 p-5">
          <PartyLogo
            game={state.game}
            cards={state.game === "price" ? state.view.cards : ""}
            title={title}
            className="min-h-24 w-full max-w-5xl shrink"
          />
          <RoomCode code={state.room} />
          <ul className="flex flex-wrap justify-center gap-2">
            {players.map((player) => (
              <li
                key={player.id}
                className="rounded-xl bg-secondary-500 px-4 py-2 text-2xl font-bold text-foreground shadow-lg"
              >
                {player.name}
              </li>
            ))}
          </ul>
        </div>
      )}
      {state && !showTitle && (
        <>
          <p className="absolute right-2 top-2 rounded-lg bg-secondary-500 px-3 py-1 font-bold uppercase text-foreground shadow-md">
            {state.room}
          </p>
          <div className="h-screen w-screen p-[2vw]">
            <ScaleToFit contain className="flex h-full w-full items-center justify-center">
              <div className={css.projector} data-sides={sides}>
                {sides && <Scoreboard state={state} players={players.filter((_, i) => i % 2 === 0)} />}
                {stage}
                <Scoreboard state={state} players={sides ? players.filter((_, i) => i % 2 === 1) : players} />
              </div>
            </ScaleToFit>
          </div>
        </>
      )}
    </main>
  );
}
