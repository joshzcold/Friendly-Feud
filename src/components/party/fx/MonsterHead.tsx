import { Mood } from "@/lib/party/useMoment";
import Face from "./Face";

/** Shared by the logo and the mascot, so both are always the same monster. */
export default function MonsterHead({ mood = "idle" }: { mood?: Mood }) {
  return (
    <>
      <g stroke="#000" strokeWidth="2.5" strokeLinejoin="round">
        <path d="M 144 50 Q 116 50 112 82 Q 128 84 144 72 Z" fill="#6d28d9" />
        <path d="M 216 50 Q 244 50 248 82 Q 232 84 216 72 Z" fill="#6d28d9" />
        <path d="M 170 22 Q 170 8 184 3 Q 186 14 192 24 Z" fill="#fde68a" />
        <path d="M 134 96 Q 130 20 180 20 Q 230 20 226 96 Q 222 110 180 110 Q 138 110 134 96 Z" fill="#a78bfa" />
        <path d="M 156 24 Q 150 14 156 8 Q 162 14 168 20 Z" fill="#6d28d9" />
      </g>
      <ellipse cx="180" cy="80" rx="24" ry="16" fill="#ddd6fe" />
      <Face mood={mood} x={180} y={54} gap={20} size={1.22} mouth={76} shine fang />
    </>
  );
}
