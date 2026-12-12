import HostBuzzerHelp from "@/components/Admin/HostBuzzerHelp";
import TitleLogo from "@/components/TitleLogo";
import { getTeamDisplayName } from "@/lib/utils";
import { Game } from "@/types/game";
import { MonitorPlay, Play, Tablet, Users } from "lucide-react";
import Image from "next/image";
import { useTranslation } from "react-i18next";

interface TitleStageProps {
  game: Game;
  room: string;
  hostPassword: string;
}

function teamPlayers(game: Game, team: number) {
  return Object.values(game.registeredPlayers ?? {})
    .filter((player) => player.team === team)
    .map((player) => player.name);
}

export default function TitleStage({ game, room, hostPassword }: TitleStageProps) {
  const { t } = useTranslation();

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      {/* PREVIEW OF THE TITLE SCREEN */}
      <div className="flex aspect-video flex-col items-center justify-center gap-4 overflow-hidden rounded-2xl border-4 border-black bg-gradient-to-t from-primary-900 via-primary-200 to-primary-900 p-4">
        {game.settings.logo_url ? (
          <div className="relative h-1/2 w-3/4">
            <Image fill style={{ objectFit: "contain" }} src={game.settings.logo_url} alt="Game logo" unoptimized />
          </div>
        ) : (
          <div className="w-3/5 pt-10">
            <TitleLogo insert={game.title_text} />
          </div>
        )}
        {game.settings.hide_join_info ? (
          <p className="rounded-lg bg-black px-3 py-1 text-sm text-white opacity-70">
            {t("Join info is hidden on the title screen")}
          </p>
        ) : (
          <div className="grid w-full grid-cols-3 gap-3">
            {[0, 1].map((team) => (
              <div
                key={`title-team-${team}`}
                className={`flex min-w-0 flex-col rounded-xl bg-secondary-500 p-2 text-center shadow ${team === 1 ? "order-3" : ""}`}
              >
                <p className="truncate text-lg font-bold text-foreground">
                  {getTeamDisplayName(game.teams[team].name, team, t)}
                </p>
                <div className="flex flex-row flex-wrap justify-center gap-1">
                  {teamPlayers(game, team).map((name, i) => (
                    <span
                      key={`title-player-${team}-${i}`}
                      className="max-w-full truncate rounded bg-primary-200 px-1.5 text-xs font-semibold text-foreground"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              </div>
            ))}
            <div className="order-2 flex flex-col items-center justify-center rounded-xl bg-secondary-500 p-2 shadow">
              <p className="text-3xl font-bold uppercase text-foreground">{room}</p>
              <p className="text-xs font-semibold text-foreground">{t("Room Code")}</p>
            </div>
          </div>
        )}
      </div>

      {/* GETTING STARTED STEPS */}
      <div className="flex flex-col gap-3 rounded-2xl bg-secondary-300 p-4 text-foreground">
        <h3 className="text-lg font-bold">{t("Getting started")}</h3>
        <ol className="flex flex-col gap-3">
          <li className="flex flex-row gap-3">
            <MonitorPlay className="shrink-0 text-success-700" />
            <span>{t("Press Open Game Window and put that window on the TV or projector.")}</span>
          </li>
          <li className="flex flex-row gap-3">
            <Users className="shrink-0 text-primary-700" />
            <span>{t("Players go to this website on their phone and type the room code to join a team.")}</span>
          </li>
          <li className="flex flex-row gap-3">
            <Play className="shrink-0 text-success-700" />
            <span>{t("When everyone is ready, press Start Round 1.")}</span>
          </li>
        </ol>
        <p className="text-sm opacity-70">{t("Change team names, the title, and the theme in Game Setup.")}</p>
        <div className="flex flex-col gap-2 border-t-2 border-secondary-500 pt-3">
          <h4 className="flex flex-row items-center gap-2 font-bold">
            <Tablet size={18} className="shrink-0 text-primary-700" />
            {t("Optional: use a tablet as the buzzer")}
          </h4>
          <HostBuzzerHelp room={room} hostPassword={hostPassword} />
        </div>
      </div>
    </div>
  );
}
