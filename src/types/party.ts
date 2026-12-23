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
  spins: number;
  double: boolean;
  turn: string;
  bank: Record<string, number>;
  winner: string;
  event: "" | "hit" | "miss" | "double" | "slip" | "spill" | "solved" | "badsolve";
  used: string[];
  words: { char: string; hidden: boolean }[][];
  hint?: string;
  answer?: string;
}

export interface PriceView {
  phase: "ready" | "guess" | "reveal" | "done";
  number: number;
  total: number;
  currency: string;
  locked: string[];
  results: { id: string; cents: number; points: number; bonus: boolean }[] | null;
  product?: { name: string; blurb: string; icon: string };
  cents?: number;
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
  stakeLimit?: number;
}

interface PartyStateBase {
  room: string;
  role: PartyRole;
  you: string;
  players: PartyPlayer[] | null;
  cue: { seq: number; name: string };
}

export type PartyState = PartyStateBase &
  ({ game: "wheel"; view: WheelView } | { game: "price"; view: PriceView } | { game: "quarry"; view: QuarryView });

export interface PartySession {
  room: string;
  id: string;
  token: string;
}

export type SendMove = (move: string, payload?: Record<string, unknown>) => void;

export interface GameViewProps<View> {
  view: View;
  role: PartyRole;
  you: string;
  players: PartyPlayer[];
  move: SendMove;
}
