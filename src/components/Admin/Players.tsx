import PlayerAvatar from "@/components/Avatar/PlayerAvatar";
import { avatarsEnabled } from "@/lib/avatars";
import { getTeamDisplayName } from "@/lib/utils";
import { Avatar, Game } from "@/src/types/game";
import { Eye, EyeOff, UserX } from "lucide-react";
import { Dispatch, RefObject, SetStateAction, useContext } from "react";
import { useTranslation } from "react-i18next";
import { GameContext } from "../../pages";

interface PlayerActionButtonsProps {
  player: Player;
  game: Game;
  setGame: Dispatch<SetStateAction<Game | null>>;
  ws: RefObject<WebSocket>;
  room: string;
  teamNumber: number;
  index: number;
}

function PlayerActionButtons({ player, game, setGame, ws, room, teamNumber, index }: PlayerActionButtonsProps) {
  const { t } = useTranslation();
  const { hostPassword } = useContext(GameContext);

  const toggleVisibility = () => {
    game.registeredPlayers[player.id].hidden = !game.registeredPlayers[player.id].hidden;
    // @ts-expect-error: need a better way to update these values
    setGame((prev) => ({ ...prev }));
    ws.current.send(
      JSON.stringify({
        action: "data",
        data: game,
        room,
        hostPassword,
      })
    );
  };

  const removePlayer = () => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(
        JSON.stringify({
          action: "quit",
          host: false,
          id: player.id,
          room,
        })
      );
    }
  };

  return (
    <div className="flex shrink-0 flex-row gap-1">
      {/* Toggle visibility button */}
      <button
        className={`rounded-lg border-2 p-1.5 text-foreground hover:opacity-80 ${
          player.hidden ? "border-warning-900 bg-warning-200" : "border-secondary-700 bg-secondary-200"
        }`}
        id={`player${index}Team${teamNumber}HideGameButton`}
        onClick={toggleVisibility}
        title={t(player.hidden ? "Remove player's blindfold" : "Blindfold player")}
        aria-label={t(player.hidden ? "Remove player's blindfold" : "Blindfold player")}
      >
        {player.hidden ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
      {/* Remove player button */}
      <button
        id={`player${index}Team${teamNumber}QuitButton`}
        className="rounded-lg border-2 border-failure-900 bg-failure-200 p-1.5 text-foreground hover:bg-failure-500"
        onClick={removePlayer}
        title={t("Remove player from game")}
        aria-label={t("Remove player from game")}
      >
        <UserX size={16} />
      </button>
    </div>
  );
}

interface TeamSectionProps {
  team: Player[];
  teamNumber: number;
  game: Game;
  setGame: Dispatch<SetStateAction<Game | null>>;
  ws: RefObject<WebSocket>;
  room: string;
}

function TeamSection({ team, teamNumber, game, setGame, ws, room }: TeamSectionProps) {
  const { t } = useTranslation();
  if (team.length === 0) {
    return <p className="px-1 text-sm italic text-foreground opacity-60">{t("No players yet")}</p>;
  }
  return (
    <ul className="flex flex-col gap-1">
      {team.map((player, index) => (
        <li
          key={`teamSection-player-${player.id}`}
          className="flex flex-row items-center gap-2 rounded-lg bg-secondary-300 py-1 pl-2 pr-1"
        >
          {avatarsEnabled(game) && <PlayerAvatar avatar={player.avatar} size={28} />}
          <p className="min-w-0 grow truncate font-semibold text-foreground" title={player.name}>
            {player.name}
          </p>
          <PlayerActionButtons
            player={player}
            game={game}
            setGame={setGame}
            ws={ws}
            room={room}
            teamNumber={teamNumber}
            index={index}
          />
        </li>
      ))}
    </ul>
  );
}

interface PlayersProps {
  game: Game;
  setGame: Dispatch<SetStateAction<Game | null>>;
  ws: RefObject<WebSocket>;
  room: string;
}

interface Player {
  id: string;
  name: string;
  hidden: boolean;
  avatar?: Avatar | null;
}

export default function Players({ game, setGame, ws, room }: PlayersProps) {
  const { t } = useTranslation();
  const teams: Player[][] = [[], []];
  Object.entries(game.registeredPlayers || []).forEach(([id, player]) => {
    if ("team" in player && player.team !== null) {
      teams[player.team]?.push({ id, name: player.name, hidden: player.hidden, avatar: player.avatar });
    }
  });

  return (
    <div id="playersList" className="flex flex-col gap-3">
      {[0, 1].map((teamIndex) => (
        <div key={`players-team-${teamIndex}`} className="flex flex-col gap-1">
          <p className="flex flex-row items-center justify-between text-sm font-bold uppercase text-foreground opacity-80">
            <span className="truncate">{getTeamDisplayName(game.teams[teamIndex].name, teamIndex, t)}</span>
            <span>{teams[teamIndex].length}</span>
          </p>
          <TeamSection
            team={teams[teamIndex]}
            teamNumber={teamIndex + 1}
            game={game}
            setGame={setGame}
            ws={ws}
            room={room}
          />
        </div>
      ))}
    </div>
  );
}
