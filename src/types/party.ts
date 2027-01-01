export type PartyGameId = "wheel" | "price" | "quarry";
export type PartyRole = "host" | "player" | "board";

export interface PartyPlayer {
  id: string;
  name: string;
  score: number;
  connected: boolean;
}

export interface WheelView {
  phase: "ready" | "spin" | "guess" | "solved" | "done";
  number: number;
  total: number;
  wedges: { kind: "points" | "double" | "slip" | "spill"; value: number }[];
  wedge: number;
  /** Wedges travelled in total, so the dial can keep turning from where it stopped. */
  turned: number;
  /** Power of the last spin from 0 to 100, or -1 when the host spun at random. */
  power: number;
  spins: number;
  double: boolean;
  turn: string;
  bank: Record<string, number>;
  winner: string;
  event: "" | "hit" | "miss" | "double" | "slip" | "spill" | "solved" | "badsolve";
  used: string[];
  /** The last letter guessed. */
  letter: string;
  solveBonus: number;
  words: { char: string; hidden: boolean }[][];
  hint?: string;
  answer?: string;
  /** Only sent to the host. */
  hideFromHost?: boolean;
}

export interface PriceView {
  phase: "ready" | "guess" | "reveal" | "done";
  number: number;
  total: number;
  currency: string;
  credit: string;
  /** Set when every item is a card of that game. */
  cards: "" | "magic" | "pokemon";
  locked: string[];
  results: { id: string; cents: number; points: number; bonus: boolean; skipped: boolean }[] | null;
  /** `image` is the id of an uploaded picture, or empty to show the emoji. */
  product?: { name: string; blurb: string; icon: string; image: string };
  cents?: number;
  /** Only sent to the host. */
  hideFromHost?: boolean;
  myGuess?: number;
}

export interface QuarryEntry {
  id: string;
  staked: boolean;
  answered: boolean;
  judged: boolean;
  correct: boolean;
  stake?: number;
  answer?: string;
}

export interface QuarryView {
  phase: "ready" | "board" | "reading" | "open" | "answering" | "reveal" | "stake" | "dig" | "judge" | "done";
  seams: { name: string; gems: { value: number; mined: boolean }[] }[];
  picker: string;
  buzzed: string;
  winner: string;
  locked: string[];
  topic?: string;
  value?: number;
  motherlode?: boolean;
  question?: string;
  answer?: string;
  entries?: QuarryEntry[];
  /** Only sent to the host. */
  canUndo?: boolean;
  stakeLimit?: number;
}

interface PartyStateBase {
  room: string;
  /** The built-in pack in play, or empty for the host's own file. */
  pack: string;
  role: PartyRole;
  you: string;
  /** The look the host picked for the game window, or empty. */
  theme: string;
  mascotHidden: boolean;
  /** Hides the little characters that stand for players. */
  charactersHidden: boolean;
  /** Keeps the room code off the game window. */
  codeHidden: boolean;
  /** Id of the host's own logo, or empty. */
  logo: string;
  /** `track` is the id of the host's own music, or empty for the built-in tune. */
  music: { track: string; playing: boolean; volume: number };
  players: PartyPlayer[] | null;
  cue: { seq: number; name: string };
}

export type PartyState = PartyStateBase &
  ({ game: "wheel"; view: WheelView } | { game: "price"; view: PriceView } | { game: "quarry"; view: QuarryView });

export interface PartySession {
  room: string;
  id: string;
  token: string;
  role: PartyRole;
}

export type SendMove = (move: string, payload?: Record<string, unknown>) => void;

export interface GameViewProps<View> {
  view: View;
  room: string;
  codeHidden: boolean;
  role: PartyRole;
  you: string;
  players: PartyPlayer[];
  move: SendMove;
}
