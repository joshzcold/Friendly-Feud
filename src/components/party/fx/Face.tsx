import { Mood } from "@/lib/party/useMoment";
import css from "./fx.module.css";

interface FaceProps {
  mood: Mood;
  x: number;
  y: number;
  /** Distance from the middle to each eye. */
  gap?: number;
  size?: number;
  eyes?: 1 | 2 | 3;
  /** Leave out for characters with a beak or a snout. */
  mouth?: number;
  shine?: boolean;
  fang?: boolean;
}

/** Each fang hangs from the lip of the mouth for that mood. */
const SMILE = "M 2.5 -4 L 5.5 3 L 8.5 -4";
const FANGS: Record<Mood, string> = {
  idle: "M 1.5 3.4 L 5.5 10 L 7.5 0.2",
  meh: "M 1.5 2.6 L 4.5 9 L 7 1.6",
  happy: SMILE,
  party: SMILE,
  star: SMILE,
  sad: "M 1.5 1.2 L 5.5 8.5 L 7.5 4.4",
  tense: "M -0.5 -6 L 1.2 -1 L 3 -4.5",
  wow: "M 0 -8 L 2.4 -1 L 4.5 -6",
  shock: "M 0 -11 L 2.6 -3 L 5 -8.5",
};

/** Open mouths, as the half width and half height of an oval. */
const GASPS: Partial<Record<Mood, [number, number]>> = { tense: [4.5, 6], wow: [7, 8], shock: [8, 13] };

/** Width, height and pupil of each eye next to its normal size. */
const EYES: Partial<Record<Mood, [number, number, number]>> = {
  tense: [1, 1.35, 0.35],
  wow: [1.12, 1.45, 0.5],
  shock: [1.3, 1.75, 0.22],
};

const STAR =
  "M 0 -1.5 L 0.42 -0.5 L 1.5 -0.42 L 0.68 0.28 L 0.94 1.35 L 0 0.76 L -0.94 1.35 L -0.68 0.28 L -1.5 -0.42 L -0.42 -0.5 Z";

export default function Face({ mood, x, y, gap = 14, size = 1, eyes = 2, mouth, shine, fang }: FaceProps) {
  const places = { 1: [0], 2: [-gap, gap], 3: [-gap, 0, gap] }[eyes];
  const smiling = mood === "happy" || mood === "party" || mood === "star";
  const eye = 9 * size;
  const [wide, tall, pupil] = EYES[mood] ?? [1, 1.15, 0.55];
  const gasp = GASPS[mood];
  const look = mood === "sad" || mood === "meh" ? eye * 0.35 : 0;

  const drawEye = (dx: number) => {
    const cx = x + dx;
    if (mood === "star") {
      return (
        <path
          key={dx}
          d={STAR}
          transform={`translate(${cx} ${y}) scale(${eye * 0.95})`}
          fill="#fde047"
          strokeWidth={2.2 / eye}
        />
      );
    }
    if (smiling) {
      return (
        <path
          key={dx}
          d={`M ${cx - eye * 0.8} ${y + eye * 0.4} q ${eye * 0.8} ${-eye * 1.5} ${eye * 1.6} 0`}
          fill="none"
          strokeWidth="4"
        />
      );
    }
    const inward = cx - Math.sign(dx) * 1.5;
    return (
      <g key={dx}>
        {mood === "meh" ? (
          <path d={`M ${cx - eye} ${y} H ${cx + eye} A ${eye} ${eye * tall} 0 0 1 ${cx - eye} ${y} Z`} fill="#fff" />
        ) : (
          <ellipse cx={cx} cy={y} rx={eye * wide} ry={eye * tall} fill="#fff" />
        )}
        <circle
          cx={inward}
          cy={y + look + (mood === "meh" ? eye * 0.12 : 0)}
          r={mood === "meh" ? eye * 0.3 : eye * pupil}
        />
        {shine && mood !== "meh" && (
          <circle
            cx={inward + eye * pupil * 0.36}
            cy={y + look - eye * pupil * 0.44}
            r={eye * pupil * 0.36}
            fill="#fff"
            stroke="none"
          />
        )}
        {mood === "sad" && (
          <path
            d={`M ${cx - eye} ${y - eye * (dx > 0 ? 1.9 : 1.2)} L ${cx + eye} ${y - eye * (dx > 0 ? 1.2 : 1.9)}`}
            strokeWidth="3.5"
          />
        )}
      </g>
    );
  };

  const toothInFront = smiling || Boolean(gasp);
  const tooth = fang && <path d={FANGS[mood]} fill="#fff" strokeWidth="1.3" />;
  return (
    <g stroke="#000" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <g className={css.blink}>{places.map(drawEye)}</g>
      {mouth !== undefined && (
        <g transform={`translate(${x} ${mouth}) scale(${size})`}>
          {!toothInFront && tooth}
          {smiling && <path d="M -12 -4 H 12 Q 10 12 0 12 Q -10 12 -12 -4 Z" fill="#7f1d1d" />}
          {mood === "idle" && <path d="M -9 -1 Q 0 8 9 -1" fill="none" strokeWidth="3" />}
          {mood === "meh" && <path d="M -8 3 L 8 1.5" strokeWidth="3" />}
          {mood === "sad" && <path d="M -9 6 Q 0 -4 9 6" fill="none" strokeWidth="3" />}
          {gasp && <ellipse cy={mood === "shock" ? 2 : 0} rx={gasp[0]} ry={gasp[1]} fill="#7f1d1d" />}
          {toothInFront && tooth}
        </g>
      )}
    </g>
  );
}
