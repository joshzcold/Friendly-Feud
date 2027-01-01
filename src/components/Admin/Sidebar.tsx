import TitleMusic from "@/components/Admin/GameDisplay/TitleMusic";
import Panel from "@/components/Admin/Panel";
import Players from "@/components/Admin/Players";
import BuzzerTable from "@/components/BuzzerTable";
import { Game, WSEvent } from "@/types/game";
import { BellRing, Music, Users } from "lucide-react";
import { Dispatch, RefObject, SetStateAction } from "react";
import { useTranslation } from "react-i18next";

interface SidebarProps {
  game: Game;
  setGame: Dispatch<SetStateAction<Game | null>>;
  send: (data: WSEvent) => void;
  ws: RefObject<WebSocket>;
  room: string;
  titleMusicPlaying: boolean;
  setTitleMusicPlaying: (playing: boolean) => void;
}

export default function Sidebar({
  game,
  setGame,
  send,
  ws,
  room,
  titleMusicPlaying,
  setTitleMusicPlaying,
}: SidebarProps) {
  const { t } = useTranslation();
  const hasBuzzes = game.buzzed.length > 0;
  const playerCount = Object.values(game.registeredPlayers ?? {}).filter((player) => player.team !== null).length;

  return (
    <aside className="grid gap-4 md:grid-cols-2 xl:grid-cols-1">
      <Panel
        title={<span className="capitalize">{t("Buzzer Order")}</span>}
        icon={<BellRing size={20} className={hasBuzzes ? "text-warning-500" : ""} />}
        className={hasBuzzes ? "border-warning-500" : ""}
        actions={
          hasBuzzes ? (
            <button
              id="clearBuzzersButton"
              type="button"
              className="rounded-lg border-2 border-failure-900 bg-failure-200 px-3 py-1 text-sm font-semibold text-foreground hover:bg-failure-500"
              onClick={() => send({ action: "clearbuzzers" })}
            >
              {t("Clear Buzzers")}
            </button>
          ) : (
            <button
              id="clearBuzzersButtonDisabled"
              type="button"
              disabled
              className="cursor-not-allowed rounded-lg border-2 border-secondary-700 bg-secondary-300 px-3 py-1 text-sm font-semibold text-foreground opacity-50"
            >
              {t("Clear Buzzers")}
            </button>
          )
        }
      >
        {hasBuzzes ? (
          <div className="max-h-48 overflow-y-auto text-sm">
            <BuzzerTable game={game} />
          </div>
        ) : (
          <p className="text-sm text-foreground opacity-60">{t("Waiting for someone to buzz in...")}</p>
        )}
        <p className="mt-2 text-xs text-foreground opacity-60">{t("Changing rounds also clears buzzers")}</p>
      </Panel>

      <Panel
        title={<span className="capitalize">{`${t("players")} (${t("number", { count: playerCount })})`}</span>}
        icon={<Users size={20} />}
      >
        <div className="max-h-80 overflow-y-auto">
          <Players game={game} setGame={setGame} send={send} ws={ws} room={room} />
        </div>
      </Panel>

      <Panel title={t("Title Music")} icon={<Music size={20} />}>
        <TitleMusic
          send={send}
          room={room}
          game={game}
          setGame={setGame}
          isPlaying={titleMusicPlaying}
          setIsPlaying={setTitleMusicPlaying}
        />
      </Panel>
    </aside>
  );
}
