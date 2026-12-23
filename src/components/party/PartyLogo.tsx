import { PartyGameId } from "@/types/party";
import { ReactNode, useId } from "react";

/** Splits a title over two lines of similar length. */
function twoLines(title: string) {
  const words = title.split(" ");
  let best = [title];
  let width = title.length;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const longest = Math.max(...lines.map((line) => line.length));
    if (longest < width) {
      best = lines;
      width = longest;
    }
  }
  return best;
}

interface Lettering {
  x: number;
  y: number;
  width: number;
  gap: number;
  maxSize: number;
}

const OVAL: Lettering = { x: 180, y: 106, width: 230, gap: 52, maxSize: 60 };

const LETTERING: Record<PartyGameId, Lettering> = {
  wheel: { x: 180, y: 111, width: 245, gap: 37, maxSize: 40 },
  price: { x: 204, y: 82, width: 250, gap: 48, maxSize: 52 },
  quarry: { x: 180, y: 118, width: 280, gap: 44, maxSize: 50 },
};

const WEDGES = ["#3669ff", "#039", "#fbbf24", "#3669ff", "#039", "#dc2626"];
const WEDGE_COUNT = 12;

function Wheel({ id }: { id: string }) {
  const point = (degrees: number) => {
    const angle = (degrees * Math.PI) / 180;
    return `${(180 + 96 * Math.sin(angle)).toFixed(2)} ${(112 - 96 * Math.cos(angle)).toFixed(2)}`;
  };
  const step = 360 / WEDGE_COUNT;
  return (
    <>
      <circle cx="180" cy="112" r="99" fill="#000" />
      {Array.from({ length: WEDGE_COUNT }, (_, i) => (
        <path
          key={i}
          d={`M 180 112 L ${point((i - 0.5) * step)} A 96 96 0 0 1 ${point((i + 0.5) * step)} Z`}
          fill={WEDGES[i % WEDGES.length]}
          stroke="#fff"
          strokeWidth="2.5"
        />
      ))}
      <circle cx="180" cy="112" r="93" fill="none" stroke={`url(#${id}ring)`} strokeWidth="7" />
      <path d="M 163 2 L 197 2 L 180 36 Z" fill="#ffeb00" stroke="#000" strokeWidth="2.5" strokeLinejoin="round" />
      <ellipse cx="180" cy="112" rx="177" ry="60" fill={`url(#${id}blue)`} stroke="#000" strokeWidth="2" />
      <ellipse cx="180" cy="112" rx="169" ry="52.5" fill="none" stroke={`url(#${id}ring)`} strokeWidth="6" />
    </>
  );
}

const BARS = [4, 2, 6, 2, 3, 5, 2, 4, 2, 6, 3, 2, 5];

function PriceTag({ id }: { id: string }) {
  return (
    <>
      <path
        d="M 74 12 H 336 Q 352 12 352 28 V 184 Q 352 200 336 200 H 74 Q 66 200 61 193 L 12 118 Q 5 106 12 94 L 61 19 Q 66 12 74 12 Z"
        fill={`url(#${id}blue)`}
        stroke="#000"
        strokeWidth="2"
      />
      <path
        d="M 77 21 H 333 Q 343 21 343 31 V 181 Q 343 191 333 191 H 77 Q 71 191 67 186 L 21 115 Q 15 106 21 97 L 67 26 Q 71 21 77 21 Z"
        fill="none"
        stroke={`url(#${id}ring)`}
        strokeWidth="7"
      />
      <circle cx="48" cy="106" r="13" fill="#fff" stroke="#000" strokeWidth="2" />
      <circle cx="48" cy="106" r="7" fill="#404040" />
      <path d="M 48 106 C 20 80 2 62 10 34 S 42 6 46 26 S 40 78 48 106" fill="none" stroke="#000" strokeWidth="6" />
      <path d="M 48 106 C 20 80 2 62 10 34 S 42 6 46 26 S 40 78 48 106" fill="none" stroke="#fff" strokeWidth="3" />
      <rect x="112" y="142" width="126" height="38" rx="4" fill="#fff" stroke="#000" strokeWidth="1.5" />
      {BARS.map((width, i) => (
        <rect key={i} x={121 + i * 8.5} y="147" width={width} height="28" fill="#000" />
      ))}
      <circle cx="292" cy="158" r="27" fill={`url(#${id}gold)`} stroke="#000" strokeWidth="2" />
      <circle cx="292" cy="158" r="21" fill="none" stroke="#fff" strokeWidth="2.5" />
      <path
        d="M 280 153 q 6 -7 12 -2 t 12 -2 M 280 166 q 6 -7 12 -2 t 12 -2"
        fill="none"
        stroke="#000"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
    </>
  );
}

function Pickaxe() {
  return (
    <g stroke="#000" strokeWidth="2.5" strokeLinejoin="round">
      <rect x="-6" y="-8" width="12" height="236" rx="4" fill="#b45309" />
      <path d="M -50 20 Q -28 -14 0 -14 Q 28 -14 50 20 Q 26 7 0 9 Q -26 7 -50 20 Z" fill="#cbd5e1" />
      <rect x="-10" y="-17" width="20" height="28" rx="3" fill="#64748b" />
    </g>
  );
}

function Gem({ x, y, size, color }: { x: number; y: number; size: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`} stroke="#000" strokeWidth={2 / size} strokeLinejoin="round">
      <path d="M -6 -8 H 6 L 12 -1 L 0 12 L -12 -1 Z" fill={color} />
      <path d="M -6 -8 H 6 L 4 -1 H -4 Z" fill="#fff" fillOpacity="0.55" stroke="none" />
      <path d="M -12 -1 H -4 L 0 12 Z" fill="#fff" fillOpacity="0.25" stroke="none" />
    </g>
  );
}

const ROCK =
  "M 14 178 L 8 134 L 32 96 L 82 74 L 132 62 L 180 52 L 228 62 L 278 74 L 328 96 L 352 134 L 346 178 L 300 206 H 60 Z";

function Quarry({ id }: { id: string }) {
  return (
    <>
      <g transform="translate(56 48) rotate(-45) scale(0.95)">
        <Pickaxe />
      </g>
      <g transform="translate(304 48) rotate(45) scale(0.95)">
        <Pickaxe />
      </g>
      <clipPath id={`${id}rock`}>
        <path d={ROCK} />
      </clipPath>
      <g clipPath={`url(#${id}rock)`}>
        <rect width="360" height="212" fill="#8a6242" />
        <path d="M 0 104 L 70 96 L 150 106 L 240 96 L 360 108 V 212 H 0 Z" fill="#68452f" />
        <path d="M 0 158 L 80 150 L 170 160 L 270 150 L 360 160 V 212 H 0 Z" fill="#432c20" />
      </g>
      <path d={ROCK} fill="none" stroke="#000" strokeWidth="3" strokeLinejoin="round" />
      <Gem x={62} y={180} size={1.35} color="#22c55e" />
      <Gem x={121} y={185} size={1.1} color="#3669ff" />
      <Gem x={180} y={182} size={1.5} color="#dc2626" />
      <Gem x={239} y={185} size={1.1} color="#fbbf24" />
      <Gem x={298} y={180} size={1.35} color="#a855f7" />
      <Gem x={180} y={38} size={2.6} color="#3669ff" />
    </>
  );
}

function Oval({ id }: { id: string }) {
  return (
    <>
      <ellipse cx="180" cy="106" rx="174" ry="100" fill={`url(#${id}blue)`} stroke="#000" />
      <ellipse cx="180" cy="106" rx="156" ry="89" fill="none" stroke={`url(#${id}ring)`} strokeWidth="8" />
      <ellipse cx="180" cy="106" rx="141" ry="80" fill="none" stroke="#fff" strokeWidth="3.6" />
    </>
  );
}

interface PartyLogoProps {
  title: string;
  /** Leave out for the logo of the party games as a whole. */
  game?: PartyGameId;
  className?: string;
}

export default function PartyLogo({ title, game, className = "" }: PartyLogoProps) {
  const id = useId().replace(/\W/g, "");
  const lines = twoLines(title);
  const { x, y, width, gap, maxSize } = game ? LETTERING[game] : OVAL;
  const art: Record<PartyGameId, ReactNode> = {
    wheel: <Wheel id={id} />,
    price: <PriceTag id={id} />,
    quarry: <Quarry id={id} />,
  };
  return (
    <svg viewBox="0 0 360 212" className={className} role="img" aria-label={title}>
      <defs>
        <linearGradient id={`${id}blue`} x1="0.6" y1="1" x2="0.4" y2="0">
          <stop offset="0" stopColor="#039" />
          <stop offset="1" stopColor="#3669ff" />
        </linearGradient>
        <linearGradient id={`${id}ring`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#ff6603" />
          <stop offset="1" stopColor="#ffd0b2" />
        </linearGradient>
        <linearGradient id={`${id}gold`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f60" />
          <stop offset="1" stopColor="#ffeb00" />
        </linearGradient>
      </defs>
      {game ? art[game] : <Oval id={id} />}
      <g transform={`rotate(-4.3 ${x} ${y})`} fontFamily="C059" fontWeight="700" textAnchor="middle">
        {lines.map((line, i) => {
          const size = Math.min(maxSize, width / (line.length * 0.62));
          const baseline = y + size * 0.34 + (i - (lines.length - 1) / 2) * gap;
          return (
            <g key={line} fontSize={size}>
              <text x={x + 3} y={baseline + 3} fill="#404040">
                {line}
              </text>
              <text x={x} y={baseline} fill={`url(#${id}gold)`} stroke="#000" strokeWidth="1.2">
                {line}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
