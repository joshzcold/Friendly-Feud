import BoardMusic from "@/components/party/BoardMusic";
import { setFor } from "@/components/party/fx/Backdrop";
import { CastContext } from "@/components/party/fx/BoardFrame";
import Critter, { CharactersContext } from "@/components/party/fx/Critter";
import fx from "@/components/party/fx/fx.module.css";
import { mascotFor, showsCharacters } from "@/components/party/fx/Mascot";
import Particles, { shapeFor, type Burst } from "@/components/party/fx/Particles";
import Room from "@/components/party/fx/Room";
import roomCss from "@/components/party/fx/room.module.css";
import { GameBoard } from "@/components/party/GameStage";
import css from "@/components/party/party.module.css";
import PartyLogo from "@/components/party/PartyLogo";
import RoomLogo from "@/components/party/RoomLogo";
import Scoreboard from "@/components/party/Scoreboard";
import ScaleToFit from "@/components/ScaleToFit";
import StrikeOverlay from "@/components/StrikeOverlay";
import { useForcedTheme } from "@/components/ThemeProvider";
import RoomCode from "@/components/Title/RoomCode";
import { playMoment } from "@/lib/party/sounds";
import { neutralButtonClass } from "@/lib/party/styles";
import { moodOf, reducedMotion, rollMs, useMoment, useSettled, type Moment } from "@/lib/party/useMoment";
import { useParty } from "@/lib/party/useParty";
import { PartyState } from "@/types/party";
import { LogOut } from "lucide-react";
import { useTheme } from "next-themes";
import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

const MAX_SIDE_PLAYERS = 10;
const ROOMY_SIDE_PLAYERS = 6;
const STRIKE_MS = 1000;
const CLOSE_MS = 300;
const SHAKES = ["wrong", "spill", "buzz", "motherlode"];
const FLOATERS = [6, 17, 29, 41, 52, 63, 74, 85, 94];

function burstFor(state: PartyState | null, { id, name, heat }: Moment): Burst | null {
  if (!state) return null;
  const shape = shapeFor(state);
  if (heat !== undefined) {
    // A card's price leaves the show to the characters. Without them, a very good guess still deserves something.
    return name === "win" && !mascotFor(state) ? { id, shape: "confetti", pattern: "burst", count: 90 } : null;
  }
  switch (name) {
    case "right":
    case "double":
      return { id, shape, pattern: "burst", count: 60 };
    case "win":
      return { id, shape: "confetti", pattern: "cannons", count: 170 };
    case "motherlode":
      return { id, shape: "gem", pattern: "rain", count: 110 };
    case "wrong":
    case "slip":
    case "spill":
      // On the wheel the smoke would hide the line that says what went wrong.
      return state.game === "wheel" ? null : { id, shape: "dust", pattern: "puff", count: 26 };
    default:
      return null;
  }
}

/** Browsers may refuse to close a window that a person opened, so that one goes to the lobby. */
function closeWindow() {
  window.close();
  setTimeout(() => window.location.assign("/party"), CLOSE_MS);
}

export default function PartyBoardPage() {
  const { t } = useTranslation();
  const { query } = useRouter();
  const { state, connected, enter } = useParty();
  const room = typeof query.room === "string" ? query.room : "";
  const { theme: ownTheme } = useTheme();
  const theme = state?.theme || ownTheme;
  useForcedTheme(state?.theme);
  const [strike, setStrike] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const settled = useSettled(state);
  const moment = useMoment(state, connected);
  const mascot = mascotFor(state);
  const characters = showsCharacters(state);
  const cast = useMemo(() => (mascot || characters ? { mascot, moment } : null), [mascot, characters, moment]);

  useEffect(() => {
    if (room) enter({ action: "watch_room", room });
  }, [room, enter]);

  const { id, name } = moment;
  const rolling = state?.game === "price" ? rollMs(state.view.cents ?? 0) : 0;
  useEffect(() => {
    if (!name) return;
    playMoment(name, rolling);
    if (name === "wrong") setStrike(true);
    if (SHAKES.includes(name) && !reducedMotion()) {
      stage.current?.animate(
        [0, -12, 11, -8, 6, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
        { duration: 450 }
      );
    }
  }, [id, name, rolling]);

  useEffect(() => {
    if (!strike) return;
    const timer = setTimeout(() => setStrike(false), STRIKE_MS);
    return () => clearTimeout(timer);
  }, [strike]);

  const players = settled?.players ?? [];
  const showTitle = state?.view.phase === "ready";
  const sides = players.length > 0 && players.length <= MAX_SIDE_PLAYERS;
  // The green screen has to stay one flat color.
  const scenery = state ? setFor(state) : "lobby";
  const place = showTitle || theme === "chromaKey" ? null : scenery;
  const board = state && <GameBoard key={state.game} state={state} move={() => {}} />;

  return (
    <CharactersContext value={characters}>
      <main
        className={`${theme ?? "default"} game-screen ${css.page} ${place ? roomCss.inside : ""}`}
        data-moment={moment.name}
      >
        <Head>
          <title>{t("Party games")}</title>
        </Head>
        {place && <Room set={place} />}
        {!connected && <p className={css.offline}>{t("Reconnecting")}</p>}
        <StrikeOverlay count={strike ? 1 : null} />
        <Particles burst={burstFor(state, moment)} />
        {state && <BoardMusic state={state} />}
        {!state && (
          <div className={`flex h-screen flex-col items-center justify-center gap-8 p-8 text-center ${fx.noRoom}`}>
            <PartyLogo title={t("Party games")} className="w-full max-w-md" />
            <p className="text-3xl font-bold">{t("This window needs an open room")}</p>
            <button id="boardQuit" className={`${neutralButtonClass} px-8 text-xl`} onClick={closeWindow}>
              <LogOut size={24} />
              {t("Quit")}
            </button>
          </div>
        )}
        {state && showTitle && (
          <div className="title-page-background flex h-screen flex-col items-center justify-center gap-[3vh] overflow-y-auto bg-gradient-to-t from-primary-900 via-primary-200 to-primary-900 p-5">
            <div className={fx.titleScene}>
              {FLOATERS.map((left, i) => (
                <svg
                  key={left}
                  viewBox="-13 -13 26 26"
                  className={fx.floater}
                  style={{
                    left: `${left}%`,
                    animationDelay: `${-((i * 7) % 16)}s`,
                    animationDuration: `${14 + (i % 4) * 3}s`,
                  }}
                  aria-hidden="true"
                >
                  {state.game === "quarry" ? (
                    <path d="M -7 -9 H 7 L 12 -2 L 0 11 L -12 -2 Z" fill="#fff" />
                  ) : state.game === "price" && !state.view.cards ? (
                    <circle r="11" fill="#fff" />
                  ) : (
                    <path d="M 0 -12 Q 2 -2 12 0 Q 2 2 0 12 Q -2 2 -12 0 Q -2 -2 0 -12 Z" fill="#fff" />
                  )}
                </svg>
              ))}
            </div>
            <RoomLogo state={state} className={`relative min-h-24 w-full max-w-5xl shrink ${fx.titleLogo}`} />
            {!state.codeHidden && (
              <div className="relative">
                <RoomCode code={state.room} />
              </div>
            )}
            <ul className="relative flex flex-wrap justify-center gap-2">
              {players.map((player) => (
                <li
                  key={player.id}
                  className={`flex items-center gap-2 rounded-xl bg-secondary-500 px-4 py-2 text-2xl font-bold text-foreground shadow-lg ${fx.joined}`}
                >
                  <Critter seed={player.id} mood="idle" className="size-12" />
                  {player.name}
                </li>
              ))}
            </ul>
          </div>
        )}
        {state && !showTitle && (
          <>
            {!state.codeHidden && (
              <p className="absolute right-2 top-2 rounded-lg bg-secondary-500 px-4 py-1 text-2xl font-bold uppercase text-foreground shadow-md">
                {state.room}
              </p>
            )}
            <div ref={stage} className="h-screen w-screen p-[2vw]">
              <ScaleToFit contain className="flex h-full w-full items-center justify-center">
                <div
                  className={css.projector}
                  data-sides={sides}
                  data-crowded={players.length > ROOMY_SIDE_PLAYERS}
                  data-characters={Boolean(cast)}
                >
                  {sides && (
                    <Scoreboard
                      crowd={moment.heat === undefined ? "idle" : moodOf(moment)}
                      state={settled ?? state}
                      players={players.filter((_, i) => i % 2 === 0)}
                    />
                  )}
                  <CastContext value={cast}>{board}</CastContext>
                  <Scoreboard
                    crowd={moment.heat === undefined ? "idle" : moodOf(moment)}
                    state={settled ?? state}
                    players={sides ? players.filter((_, i) => i % 2 === 1) : players}
                  />
                </div>
              </ScaleToFit>
            </div>
          </>
        )}
      </main>
    </CharactersContext>
  );
}
