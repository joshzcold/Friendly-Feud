import PlayerAvatar from "@/components/Avatar/PlayerAvatar";
import { RegisteredPlayer } from "@/types/game";

interface TeamProps {
  team: string;
  players: RegisteredPlayer[];
  showAvatars: boolean;
}

export default function Team({ team, players, showAvatars }: TeamProps) {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl bg-secondary-500 text-center shadow-lg">
      <p className="rounded-t-xl bg-secondary-700 py-2 text-4xl font-bold text-foreground shadow-sm" id="team-name">
        {team}
      </p>
      <div className="relative min-h-0 flex-1">
        <div className="absolute inset-0 overflow-y-auto">
          <div className="flex flex-row flex-wrap justify-center px-2">
            {players.map((player, index) => (
              <div
                key={`${player.name}-${index}`}
                className="m-2 flex w-20 flex-col items-center gap-1 rounded-lg bg-primary-200 p-2 xl:w-28"
              >
                {showAvatars && <PlayerAvatar avatar={player.avatar} size={48} />}
                <p className="w-full truncate font-bold text-foreground">{player.name}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
