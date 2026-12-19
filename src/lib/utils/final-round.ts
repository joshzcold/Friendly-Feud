import { FinalRound, Game } from "@/src/types/game";

/**
 * In a team vs team final round, the team a final round player (0 or 1) plays for.
 * Player 1 plays for the first team unless the host swapped the teams.
 */
export function getFinalRoundTeam(game: Game, player: number): number {
  return game.settings.final_round_teams_swapped ? 1 - player : player;
}

/** In a team vs team final round, whether a player's (0 or 1) points were already given to their team. */
export function isFinalRoundPointsGiven(game: Game, player: number): boolean {
  return game.final_round_points_given?.[player] === true;
}

/** Whether any final round player's points were already given to their team. */
export function anyFinalRoundPointsGiven(game: Game): boolean {
  return [0, 1].some((player) => isFinalRoundPointsGiven(game, player));
}

/**
 * The final round points multiplier. It only applies in team vs team mode, so the normal
 * final round still plays to 200. Rooms saved before it existed count as x1.
 */
export function getFinalRoundMultiplier(game: Game): number {
  if (!game.settings.final_round_teams) return 1;
  const multiply = game.final_round_multiply ?? 1;
  return multiply >= 1 ? multiply : 1;
}

/** One final round player's points, with the final round multiplier applied. */
export function getFinalRoundPoints(game: Game, rows: FinalRound[]): number {
  return rows.reduce((sum, row) => sum + row.points, 0) * getFinalRoundMultiplier(game);
}
