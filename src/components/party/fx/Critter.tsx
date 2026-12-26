import { Mood } from "@/lib/party/useMoment";
import { createContext, useContext } from "react";
import Face from "./Face";
import css from "./fx.module.css";

const COLORS = ["#f97316", "#22c55e", "#38bdf8", "#ec4899", "#facc15", "#a78bfa", "#ef4444", "#2dd4bf"];

const BODIES = [
  "M 14 92 Q 8 34 50 32 Q 92 34 86 92 Z",
  "M 18 40 Q 18 30 28 30 H 72 Q 82 30 82 40 V 84 Q 82 94 72 94 H 28 Q 18 94 18 84 Z",
  "M 50 28 Q 92 60 86 82 Q 80 95 50 95 Q 20 95 14 82 Q 8 60 50 28 Z",
  "M 12 62 Q 12 30 50 30 Q 88 30 88 62 Q 88 95 50 95 Q 12 95 12 62 Z",
  "M 14 94 V 58 Q 14 30 50 30 Q 86 30 86 58 V 94 L 74 84 L 62 94 L 50 84 L 38 94 L 26 84 Z",
];

const TOPS = [
  <path key="ears" d="M 22 44 L 20 12 L 42 32 Z M 78 44 L 80 12 L 58 32 Z" />,
  <path key="horns" d="M 26 40 Q 12 30 16 12 Q 26 26 40 32 Z M 74 40 Q 88 30 84 12 Q 74 26 60 32 Z" fill="#fef3c7" />,
  <g key="antennae">
    <path d="M 38 36 Q 34 20 28 14 M 62 36 Q 66 20 72 14" fill="none" strokeWidth="4" />
    <circle cx="28" cy="13" r="7" />
    <circle cx="72" cy="13" r="7" />
  </g>,
  <path key="leaf" d="M 50 34 Q 46 18 30 12 Q 28 28 50 32 Q 56 10 74 8 Q 74 28 50 34 Z" fill="#4ade80" />,
  <path key="tuft" d="M 32 38 L 30 14 L 42 26 L 50 6 L 58 26 L 70 14 L 68 38 Z" />,
];

function hash(text: string) {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0;
  return value;
}

/** Characters only join the trading card games, so they are off unless a page turns them on. */
export const CharactersContext = createContext(false);

interface CritterProps {
  /** The player's id, so everyone sees the same creature for the same player. */
  seed: string;
  mood?: Mood;
  className?: string;
}

export default function Critter({ seed, mood = "idle", className = "" }: CritterProps) {
  const shown = useContext(CharactersContext);
  if (!shown) return null;
  const value = hash(seed);
  const color = COLORS[value % COLORS.length];
  const eyes = ([2, 2, 1, 2, 3] as const)[(value >>> 13) % 5];
  return (
    <svg
      viewBox="0 0 100 100"
      className={`${css.character} ${className}`}
      data-critter
      data-mood={mood}
      aria-hidden="true"
    >
      <g className={css.body}>
        <g fill={color} stroke="#000" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
          {TOPS[(value >>> 9) % TOPS.length]}
          <path d={BODIES[(value >>> 5) % BODIES.length]} />
        </g>
        <ellipse cx="50" cy="82" rx="20" ry="9" fill="#fff" fillOpacity="0.3" />
        <Face mood={mood} x={50} y={54} gap={eyes === 3 ? 20 : 15} eyes={eyes} mouth={73} />
      </g>
    </svg>
  );
}
