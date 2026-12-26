import { Mood } from "@/lib/party/useMoment";
import { PartyState } from "@/types/party";
import { ReactNode } from "react";
import css from "./fx.module.css";
import MonsterHead from "./MonsterHead";
import OwlHead from "./OwlHead";

type MascotId = "magic" | "pokemon";

const line = { stroke: "#000", strokeWidth: 3, strokeLinejoin: "round", strokeLinecap: "round" } as const;

function Arms({ color, right }: { color: string; right?: ReactNode }) {
  return (
    <>
      <g className={css.armLeft} {...line}>
        <path d="M 44 124 Q 18 128 16 152 Q 24 162 34 152 Q 36 142 52 142 Z" fill={color} />
      </g>
      <g className={css.armRight} data-tool={Boolean(right)} {...line}>
        {right}
        <path d="M 156 124 Q 182 128 184 152 Q 176 162 166 152 Q 164 142 148 142 Z" fill={color} />
      </g>
    </>
  );
}

/** An owl in a wizard's hat. */
function Owl({ mood }: { mood: Mood }) {
  const wand = (
    <g transform="translate(176 146) rotate(14)">
      <rect x="-4" y="-66" width="8" height="78" rx="3" fill="#78350f" />
      <path
        className={css.twinkle}
        d="M 0 -92 Q 3 -73 20 -70 Q 3 -67 0 -48 Q -3 -67 -20 -70 Q -3 -73 0 -92 Z"
        fill="#fde047"
      />
    </g>
  );
  return (
    <>
      <Arms color="#7e22ce" right={wand} />
      <g {...line}>
        <path d="M 78 182 V 192 M 88 182 V 192 M 112 182 V 192 M 122 182 V 192" stroke="#f59e0b" strokeWidth="6" />
        <path d="M 38 120 Q 38 54 100 54 Q 162 54 162 120 Q 162 186 100 186 Q 38 186 38 120 Z" fill="#a855f7" />
        <path d="M 62 146 Q 62 116 100 116 Q 138 116 138 146 Q 138 182 100 182 Q 62 182 62 146 Z" fill="#f3e8ff" />
        <path
          d="M 78 138 q 7 8 14 0 M 108 138 q 7 8 14 0 M 93 152 q 7 8 14 0 M 78 164 q 7 8 14 0 M 108 164 q 7 8 14 0"
          fill="none"
          stroke="#7e22ce"
        />
      </g>
      <OwlHead mood={mood} />
    </>
  );
}

/** A short arm ending in the same paw that holds the sign in the logo. */
function Paw() {
  return (
    <g className={css.armLeft} data-stubby {...line}>
      <path
        d="M 42 134 Q 34 146 31 156 Q 24 172 38 177 Q 54 180 57 166 Q 62 150 62 138 Q 52 126 42 134 Z"
        fill="#a78bfa"
      />
      <path d="M 37 168 L 36 176 M 46 169 L 46 177" strokeWidth="2.5" />
    </g>
  );
}

/** The made-up monster from the logo. */
function Monster({ mood }: { mood: Mood }) {
  return (
    <>
      <g {...line}>
        <path
          d="M 50 188 Q 40 122 74 122 H 126 Q 160 122 150 188 Q 135 195 120 188 H 80 Q 65 195 50 188 Z"
          fill="#a78bfa"
        />
        <path d="M 74 187 Q 72 140 100 140 Q 128 140 126 187 Z" fill="#ddd6fe" />
      </g>
      <Paw />
      <g transform="translate(200 0) scale(-1 1)">
        <Paw />
      </g>
      <g transform="translate(-134 0) scale(1.3)">
        <MonsterHead mood={mood} />
      </g>
    </>
  );
}

const mascots: Record<MascotId, (props: { mood: Mood }) => ReactNode> = {
  magic: Owl,
  pokemon: Monster,
};

/** Only the trading card games have characters, and the host can hide them. */
export const cardsOf = (state: PartyState | null): MascotId | null =>
  state?.game === "price" ? state.view.cards || null : null;

export const mascotFor = (state: PartyState | null) => (state?.mascotHidden ? null : cardsOf(state));

export const showsCharacters = (state: PartyState | null) => cardsOf(state) !== null && !state?.charactersHidden;

export default function Mascot({ id, mood, className = "" }: { id: MascotId; mood: Mood; className?: string }) {
  const Character = mascots[id];
  return (
    <svg
      viewBox="0 0 200 200"
      className={`${css.character} ${className}`}
      data-mascot={id}
      data-mood={mood}
      aria-hidden="true"
    >
      <g className={css.body}>
        <Character mood={mood} />
      </g>
    </svg>
  );
}
