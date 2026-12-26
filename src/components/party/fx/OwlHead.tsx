import { Mood } from "@/lib/party/useMoment";
import Face from "./Face";

const line = { stroke: "#000", strokeWidth: 3, strokeLinejoin: "round", strokeLinecap: "round" } as const;

/** The top of the owl in a wizard's hat, shared by the Magic logo and the mascot. */
export default function OwlHead({ mood = "idle" }: { mood?: Mood }) {
  return (
    <>
      <g {...line}>
        <circle cx="76" cy="90" r="24" fill="#f3e8ff" />
        <circle cx="124" cy="90" r="24" fill="#f3e8ff" />
        <path d="M 58 56 Q 82 34 92 2 Q 112 6 124 18 Q 114 20 118 32 Q 128 48 142 56 Z" fill="#1d4ed8" />
        <path d="M 40 58 Q 100 78 160 58 Q 100 40 40 58 Z" fill="#1d4ed8" />
        <path d="M 66 50 Q 100 62 134 50 L 140 58 Q 100 72 60 58 Z" fill="#f59e0b" />
      </g>
      <Face mood={mood} x={100} y={90} gap={24} size={1.35} />
      <path d="M 90 102 H 110 L 100 120 Z" fill="#f59e0b" {...line} />
    </>
  );
}
