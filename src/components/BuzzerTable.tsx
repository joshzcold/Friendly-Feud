import PlayerAvatar from "@/components/Avatar/PlayerAvatar";
import { avatarsEnabled } from "@/lib/avatars";
import { Avatar, Game } from "@/types/game";
import { useTranslation } from "react-i18next";

interface BuzzerTableProps {
  game: Game;
}

export default function BuzzerTable({ game }: BuzzerTableProps) {
  const { t } = useTranslation();

  if (!game?.buzzed) return null;
  const showAvatars = avatarsEnabled(game);

  return (
    <table className="w-full">
      <thead>
        <tr className="text-left text-foreground">
          <th>#</th>
          <th>{t("team")}</th>
          <th>{t("player")}</th>
          <th>{t("time")}</th>
        </tr>
      </thead>
      <tbody>
        {game.buzzed.length > 0 &&
          game.buzzed.map((buzz, index) => {
            let playerName = t("User not found");
            let teamName = t("Team not found");
            let avatar: Avatar | null | undefined = null;
            if (buzz.id) {
              // Buzz from a player
              const player = game.registeredPlayers[buzz.id];
              const teamIndex = player?.team;

              if (player && typeof teamIndex === "number" && teamIndex >= 0 && teamIndex < 2) {
                const team = game.teams[teamIndex];
                if (team?.name) {
                  teamName = team.name;
                }
              }
              playerName = player?.name;
              avatar = player?.avatar;
            } else if ("team" in buzz) {
              // Buzz from buzzers page instead of player
              const team = game.teams[buzz.team];
              if (team?.name) {
                teamName = team.name;
              }
              playerName = "";
            }

            return (
              <tr key={`buzzer-${buzz.id}-${index}`}>
                <td id={`playerBuzzed${index}NumberText`} className="text-left text-foreground">
                  {t("number", { count: index + 1 })}
                </td>

                <td id={`playerBuzzed${index}TeamNameText`} className="text-left text-foreground">
                  {teamName}
                </td>

                <td className="text-left text-foreground">
                  <div className="flex flex-row items-center gap-2">
                    {showAvatars && <PlayerAvatar avatar={avatar} size={28} />}
                    <span id={`playerBuzzed${index}NameText`}>{playerName}</span>
                  </div>
                </td>

                <td id={`playerBuzzer${index}BuzzerTimeText`} className="text-left text-foreground">
                  {buzz.time ? <span>{((buzz.time - game.round_start_time) / 1000).toFixed(2)}s</span> : <div></div>}
                </td>
              </tr>
            );
          })}
      </tbody>
    </table>
  );
}
