import { PartyPlayer } from "@/types/party";

export const placeOf = (players: PartyPlayer[], score: number) =>
  players.filter((player) => player.score > score).length + 1;

export const winnersOf = (players: PartyPlayer[]) =>
  players.length ? players.filter((player) => placeOf(players, player.score) === 1) : [];
