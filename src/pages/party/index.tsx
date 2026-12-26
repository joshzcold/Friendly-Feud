import { setFor } from "@/components/party/fx/Backdrop";
import { CharactersContext } from "@/components/party/fx/Critter";
import { showsCharacters } from "@/components/party/fx/Mascot";
import Particles, { shapeFor } from "@/components/party/fx/Particles";
import Room from "@/components/party/fx/Room";
import roomCss from "@/components/party/fx/room.module.css";
import { GameBoard, GameControls } from "@/components/party/GameStage";
import HostConsole from "@/components/party/HostConsole";
import Lobby from "@/components/party/Lobby";
import css from "@/components/party/party.module.css";
import RoomLogo from "@/components/party/RoomLogo";
import Scoreboard from "@/components/party/Scoreboard";
import { useSettled } from "@/lib/party/useMoment";
import { useParty } from "@/lib/party/useParty";
import { SendMove } from "@/types/party";
import Head from "next/head";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

const MAX_PHONE_SCORES = 2;

export default function PartyPage() {
  const { t } = useTranslation();
  const { state, connected, previousRoom, enter, send, resume } = useParty();
  const move: SendMove = (name, payload) => send({ action: "move", move: name, payload });

  useEffect(() => resume(), [resume]);

  const settled = useSettled(state);
  const players = settled?.players ?? [];
  const score = players.find((player) => player.id === state?.you)?.score;
  const [seen, setSeen] = useState(score);
  const [gains, setGains] = useState(0);
  if (seen !== score) {
    setSeen(score);
    if (seen !== undefined && score !== undefined && score > seen) setGains(gains + 1);
  }
  const myTurn =
    settled?.role === "player" &&
    ((settled.game === "wheel" && settled.view.phase === "spin" && settled.view.turn === settled.you) ||
      (settled.game === "quarry" &&
        ((settled.view.phase === "board" && settled.view.picker === settled.you) ||
          (settled.view.phase === "answering" && settled.view.buzzed === settled.you))));
  useEffect(() => {
    if (myTurn) navigator.vibrate?.(150);
  }, [myTurn]);
  const room = state?.room;
  useEffect(() => {
    // Newer browsers return a promise here, which React would mistake for a cleanup function.
    window.scrollTo(0, 0);
  }, [room]);
  const phoneScores =
    players.length > MAX_PHONE_SCORES ? players.filter((player) => player.id === state?.you) : players;

  return (
    <CharactersContext value={showsCharacters(state)}>
      <main className={`${css.page} ${state?.role === "host" ? "" : roomCss.inside}`}>
        <Head>
          <title>{t("Party games")}</title>
        </Head>
        {state?.role !== "host" && <Room set={state ? setFor(state) : "lobby"} />}
        {!connected && <p className={css.offline}>{t("Reconnecting")}</p>}
        {!state && (
          <Lobby
            previousRoom={previousRoom}
            onReturn={() => resume(true)}
            onHost={(game, pack) => enter({ action: "host_room", game, pack })}
            onJoin={(room, name) => enter({ action: "join_room", room, name })}
          />
        )}
        {state?.role === "host" && <HostConsole state={state} move={move} send={send} />}
        {state?.role === "player" && (
          <div className={`${css.phone} mx-auto flex max-w-3xl flex-col gap-3 p-3`}>
            <header className="flex items-center justify-between gap-3">
              <RoomLogo state={state} className={`max-w-28 ${css.phoneLogo}`} />
              <Scoreboard state={settled ?? state} players={phoneScores} />
              <button
                id="partyLeave"
                className="w-20 shrink-0 rounded-lg bg-secondary-500 p-2 font-bold uppercase text-foreground shadow-md hover:bg-secondary-200"
                onClick={() => window.confirm(t("Leave this game?")) && send({ action: "quit" })}
              >
                {t("Quit")}
              </button>
            </header>
            {gains > 0 && state.game !== "price" && (
              <Particles burst={{ id: gains, shape: shapeFor(state), pattern: "burst", count: 28 }} />
            )}
            <GameBoard key={`${state.game}-board`} state={state} move={move} />
            <GameControls key={`${state.game}-controls`} state={state} move={move} />
          </div>
        )}
      </main>
    </CharactersContext>
  );
}
