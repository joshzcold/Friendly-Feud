import { Game, WSEvent } from "@/types/game";
import { Dispatch, SetStateAction } from "react";

export interface AdminControls {
  game: Game;
  setGame: Dispatch<SetStateAction<Game | null>>;
  send: (data: WSEvent) => void;
  /** Applies a change to a copy of the game, stores it locally and broadcasts it to every screen. */
  updateGame: (mutate: (game: Game) => void) => void;
}
