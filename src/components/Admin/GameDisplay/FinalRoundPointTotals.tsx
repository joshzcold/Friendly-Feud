import ControlButton from "@/components/Admin/ControlButton";
import {
  anyFinalRoundPointsGiven,
  getFinalRoundPoints,
  getFinalRoundTeam,
  getTeamDisplayName,
  isFinalRoundPointsGiven,
} from "@/lib/utils";
import { Game, WSEvent } from "@/src/types/game";
import { ArrowLeftRight, Check, Plus, Trophy } from "lucide-react";
import { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";

const WIN_POINTS = 200;

interface FinalRoundPointTotalsProps {
  game: Game;
  setGame: Dispatch<SetStateAction<Game | null>>;
  send: (data: WSEvent) => void;
}

/**
 * Team vs team: player 1 plays for the first team and player 2 for the second, unless swapped.
 * Each player's total is given to their team's score instead of playing to 200 together.
 */
function TeamTotals({ game, setGame, send }: FinalRoundPointTotalsProps) {
  const { t } = useTranslation();
  // Kept in game state so the server remembers it when the admin page reloads.
  const pointsGiven = [isFinalRoundPointsGiven(game, 0), isFinalRoundPointsGiven(game, 1)];
  const totals = [
    getFinalRoundPoints(game, game.final_round ?? []),
    getFinalRoundPoints(game, game.final_round_2 ?? []),
  ];
  const activePlace = game.is_final_second ? 1 : 0;

  function commit(next: Game) {
    setGame(next);
    send({ action: "data", data: next });
  }

  function givePoints(player: number) {
    if (pointsGiven[player]) return;
    const team = getFinalRoundTeam(game, player);
    const teams = game.teams.map((teamData, i) =>
      i === team ? { ...teamData, points: teamData.points + totals[player] } : teamData
    );
    const final_round_points_given = pointsGiven.map((given, i) => given || i === player);
    commit({ ...game, teams, final_round_points_given });
  }

  function swapTeams() {
    commit({
      ...game,
      settings: { ...game.settings, final_round_teams_swapped: !game.settings.final_round_teams_swapped },
    });
  }

  return (
    <div className="flex flex-row flex-wrap items-center gap-3 border-t-2 border-blue-700 pt-3 font-sans">
      {totals.map((total, player) => {
        const team = getFinalRoundTeam(game, player);
        return (
          <div
            key={`final-team-total-${player}`}
            className={`flex flex-row flex-wrap items-center gap-3 rounded-lg px-3 py-2 text-white ${
              player === activePlace ? "bg-blue-700" : "bg-blue-950"
            }`}
          >
            <div className="flex flex-col">
              <span id={`finalRoundTeam${player}TitleText`} className="text-xs font-semibold uppercase">
                {t("player")} {t("number", { count: player + 1 })} ·{" "}
                {getTeamDisplayName(game.teams[team]?.name ?? "", team, t)}
              </span>
              <span id={`finalRoundTeam${player}TotalText`} className="text-2xl font-bold">
                {t("number", { count: total })}
              </span>
            </div>
            <ControlButton
              id={`finalRoundTeam${player}GivePointsButton`}
              variant="success"
              size="sm"
              disabled={pointsGiven[player] || total === 0}
              icon={pointsGiven[player] ? <Check size={16} /> : <Plus size={16} />}
              onClick={() => givePoints(player)}
            >
              {pointsGiven[player] ? t("Points given") : t("Give {{count}} points", { count: total })}
            </ControlButton>
          </div>
        );
      })}
      <ControlButton
        id="finalRoundSwapTeamsButton"
        size="sm"
        // Swapping after points were given would split one player's points across teams.
        disabled={anyFinalRoundPointsGiven(game)}
        icon={<ArrowLeftRight size={16} />}
        onClick={swapTeams}
      >
        {t("Swap teams")}
      </ControlButton>
    </div>
  );
}

export default function FinalRoundPointTotals({ game, setGame, send }: FinalRoundPointTotalsProps) {
  const { t } = useTranslation();

  if (game.settings.final_round_teams) {
    return <TeamTotals game={game} setGame={setGame} send={send} />;
  }

  const roundOneTotal = getFinalRoundPoints(game, game.final_round ?? []);
  const roundTwoTotal = getFinalRoundPoints(game, game.final_round_2 ?? []);
  const total = roundOneTotal + roundTwoTotal;
  const won = total >= WIN_POINTS;
  const activePlace = game.is_final_second ? 1 : 0;

  return (
    <div className="flex flex-row flex-wrap items-center justify-between gap-3 border-t-2 border-blue-700 pt-3">
      <div className="flex flex-row flex-wrap gap-2 font-sans">
        {[
          { title: "Round one", value: roundOneTotal },
          { title: "Round two", value: roundTwoTotal },
        ].map((item, place) => (
          <div
            key={item.title}
            className={`flex flex-row items-baseline gap-2 rounded-lg px-3 py-1 text-white ${
              place === activePlace ? "bg-blue-700" : "bg-blue-950"
            }`}
          >
            <span id={`finalRoundPointTotal${place}TitleText`} className="text-xs font-semibold uppercase">
              {t(item.title)}
            </span>
            <span id={`finalRoundPointTotal${place}TotalText`} className="text-xl font-bold">
              {t("number", { count: item.value })}
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-row items-center gap-3">
        <span className={`font-sans text-sm text-white ${won ? "font-bold" : "opacity-70"}`}>
          {won ? (
            <span className="flex flex-row items-center gap-1 text-warning-500">
              <Trophy size={16} />
              {t("win")}!
            </span>
          ) : (
            t("{{count}} more to win", { count: WIN_POINTS - total })
          )}
        </span>
        <div
          className={`flex h-12 items-center justify-center rounded-lg border-2 bg-black px-4 text-white ${
            won ? "border-warning-500" : ""
          }`}
        >
          <p id="finalRoundPointTotal2TitleText" className="text-2xl font-bold uppercase">
            {t("Total")}{" "}
            <span id="finalRoundPointTotal2TotalText" style={{ textShadow: "2px 2px 0 black" }}>
              {t("number", { count: total })}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
