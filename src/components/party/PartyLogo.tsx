import { PartyGameId, PriceView } from "@/types/party";
import { ReactNode, useId } from "react";
import MonsterHead from "./fx/MonsterHead";
import OwlHead from "./fx/OwlHead";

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
  turn: number;
  font: string;
  /** The average width of a letter, as a share of the font size. */
  letter: number;
  /** From the top to the bottom of each line. */
  fill: [string, string];
  /** The outline and the depth behind the letters: a dark shade of the sign they are on. */
  edge: string;
}

const OVAL: Lettering = {
  x: 180,
  y: 106,
  width: 230,
  gap: 52,
  maxSize: 60,
  turn: -4.3,
  font: "C059",
  letter: 0.62,
  fill: ["#fff1a8", "#ffb81c"],
  edge: "#001a5c",
};

type LogoId = PartyGameId | "magic" | "pokemon";

const LETTERING: Record<LogoId, Lettering> = {
  wheel: {
    x: 180,
    y: 110,
    width: 246,
    gap: 36,
    maxSize: 41,
    turn: -4.3,
    font: "Shrikhand",
    letter: 0.61,
    fill: ["#fff1a8", "#ffb81c"],
    edge: "#001a5c",
  },
  price: {
    x: 206,
    y: 82,
    width: 250,
    gap: 49,
    maxSize: 46,
    turn: -4.3,
    font: "Bowlby One",
    letter: 0.73,
    fill: ["#ffffff", "#ffffff"],
    edge: "#b91c1c",
  },
  magic: {
    x: 176,
    y: 138,
    width: 236,
    gap: 40,
    maxSize: 48,
    turn: -2,
    font: "Berkshire Swash",
    letter: 0.53,
    fill: ["#fffbeb", "#fcd34d"],
    edge: "#1e0a45",
  },
  pokemon: {
    x: 166,
    y: 151,
    width: 236,
    gap: 38,
    maxSize: 40,
    turn: -3,
    font: "Titan One",
    letter: 0.66,
    fill: ["#ffffff", "#ffffff"],
    edge: "#4c1d95",
  },
  quarry: {
    x: 180,
    y: 119,
    width: 270,
    gap: 44,
    maxSize: 47,
    turn: 0,
    font: "Alfa Slab One",
    letter: 0.6,
    fill: ["#fff7e6", "#e9c58c"],
    edge: "#21120a",
  },
};

/** How far the depth behind the letters reaches, one step at a time. */
const DEPTH = [4, 3, 2, 1];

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

/** A small hanging price tag, shared by the card logos to tie them to The Price is Close. */
function HangingTag({ id, x, y, turn }: { id: string; x: number; y: number; turn: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn})`} strokeLinejoin="round">
      <path d="M 0 0 Q 10 -12 2 -26" fill="none" stroke="#000" strokeWidth="5" />
      <path d="M 0 0 Q 10 -12 2 -26" fill="none" stroke="#fff" strokeWidth="2.5" />
      <path d="M -10 -8 H 10 L 20 6 V 44 H -20 V 6 Z" fill={`url(#${id}gold)`} stroke="#000" strokeWidth="2" />
      <circle r="4.5" fill="#fff" stroke="#000" strokeWidth="1.5" />
      <path
        d="M -11 20 q 5.5 -6 11 -2 t 11 -2 M -11 32 q 5.5 -6 11 -2 t 11 -2"
        fill="none"
        stroke="#000"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </g>
  );
}

function Sparkle({ x, y, size, color = "#fff7c2" }: { x: number; y: number; size: number; color?: string }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${size})`}
      d="M 0 -10 Q 1.5 -1.5 10 0 Q 1.5 1.5 0 10 Q -1.5 1.5 -10 0 Q -1.5 -1.5 0 -10 Z"
      fill={color}
      stroke="#000"
      strokeWidth={1.2 / size}
    />
  );
}

/** An owl in a wizard's hat leaning over a spell book, with its wand beside it. */
function SpellBook({ id }: { id: string }) {
  const corner = "M 0 0 H 34 Q 29 10 19 12 Q 12 19 10 29 Q 7 34 0 34 Z";
  return (
    <>
      <linearGradient id={`${id}leather`} x1="0" y1="1" x2="0.3" y2="0">
        <stop offset="0" stopColor="#2e1065" />
        <stop offset="1" stopColor="#7e22ce" />
      </linearGradient>
      <g transform="translate(286 56) rotate(28)" stroke="#000" strokeWidth="2.5">
        <rect x="-5" y="-26" width="10" height="80" rx="3" fill="#78350f" />
        <rect x="-5" y="-26" width="10" height="14" rx="3" fill="#fef3c7" />
      </g>
      <Sparkle x={300} y={26} size={2} color="#fde047" />
      <Sparkle x={262} y={36} size={0.8} />
      <Sparkle x={330} y={58} size={0.8} />
      <Sparkle x={98} y={34} size={0.9} />
      <Sparkle x={62} y={58} size={1.3} color="#fde047" />
      <Sparkle x={36} y={28} size={0.7} />
      <g transform="translate(110 0) scale(0.7)">
        <path
          d="M 38 126 Q 38 54 100 54 Q 162 54 162 126 V 150 H 38 Z"
          fill="#a855f7"
          stroke="#000"
          strokeWidth="3.6"
        />
        <OwlHead />
      </g>
      <g stroke="#000" strokeWidth="2.5" strokeLinejoin="round">
        <path d="M 22 102 Q 22 90 34 90 H 338 Q 346 90 346 98 V 206 H 38 Q 22 206 22 190 Z" fill="#1e0a45" />
        <path d="M 34 184 H 340 V 201 H 38 Q 28 201 28 192 Q 28 184 34 184 Z" fill="#fef3c7" />
        <path d="M 36 190 H 339 M 34 195.5 H 339" stroke="#b45309" strokeWidth="1.2" />
        <path
          d="M 22 98 Q 22 86 34 86 H 338 Q 346 86 346 94 V 186 H 36 Q 22 186 22 196 Z"
          fill={`url(#${id}leather)`}
        />
      </g>
      <path d="M 44 86 V 186" stroke="#000" strokeOpacity="0.45" strokeWidth="3" />
      <g transform="translate(194 136) scale(0.68)" fill="none" stroke="#e9d5ff" strokeOpacity="0.16" strokeWidth="2.6">
        <circle r="64" />
        <circle r="55" />
        <path d="M 12 -36 A 38 38 0 1 0 36 16 A 32 32 0 1 1 12 -36 Z" fill="#e9d5ff" fillOpacity="0.08" />
        <circle r="59.5" strokeWidth="5" strokeDasharray="2 13.6" />
      </g>
      <g fill="#d97706" stroke="#000" strokeWidth="2" strokeLinejoin="round">
        <path transform="translate(346 86) scale(-1 1)" d={corner} />
      </g>
      <g fill="#7e22ce" stroke="#000" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
        <path d="M 134 76 Q 118 78 116 94 Q 120 102 126 96 Q 130 104 136 97 Q 142 102 146 92 Q 146 80 134 76 Z" />
        <path d="M 226 76 Q 242 78 244 94 Q 240 102 234 96 Q 230 104 224 97 Q 218 102 214 92 Q 214 80 226 76 Z" />
      </g>
      <HangingTag id={id} x={320} y={146} turn={-10} />
    </>
  );
}

/** A made-up monster leaning over a playing mat, with cards fanned out behind it. */
function MonsterCard({ id }: { id: string }) {
  const cards = [
    { x: 82, turn: -24, color: "#f97316" },
    { x: 278, turn: 24, color: "#ec4899" },
    { x: 116, turn: -11, color: "#84cc16" },
    { x: 244, turn: 11, color: "#38bdf8" },
  ];
  return (
    <>
      <linearGradient id={`${id}mat`} x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" stopColor="#134e4a" />
        <stop offset="1" stopColor="#0d9488" />
      </linearGradient>
      {cards.map(({ x, turn, color }) => (
        <g key={x} transform={`translate(${x} 78) rotate(${turn})`} stroke="#000" strokeLinejoin="round">
          <rect x="-34" y="-58" width="68" height="100" rx="7" fill="#fff" strokeWidth="2.5" />
          <rect x="-27" y="-51" width="54" height="86" rx="4" fill={color} strokeWidth="1.5" />
          <path
            d="M 0 -42 L 5 -31 L 17 -30 L 8 -22 L 11 -10 L 0 -17 L -11 -10 L -8 -22 L -17 -30 L -5 -31 Z"
            fill="#fff"
            stroke="none"
          />
        </g>
      ))}
      <MonsterHead />
      <path
        d="M 30 94 H 330 Q 348 94 348 112 V 188 Q 348 206 330 206 H 30 Q 12 206 12 188 V 112 Q 12 94 30 94 Z"
        fill={`url(#${id}mat)`}
        stroke="#000"
        strokeWidth="2.5"
      />
      <rect x="19" y="101" width="322" height="98" rx="12" fill="none" stroke={`url(#${id}ring)`} strokeWidth="6" />
      <g fill="#a78bfa" stroke="#000" strokeWidth="2.5">
        <path d="M 122 90 Q 122 82 134 82 Q 148 82 148 92 Q 148 104 135 104 Q 122 104 122 90 Z" />
        <path d="M 212 92 Q 212 82 226 82 Q 238 82 238 90 Q 238 104 225 104 Q 212 104 212 92 Z" />
        <path d="M 131 95 V 103 M 139 95 V 103 M 221 95 V 103 M 229 95 V 103" strokeWidth="2" strokeLinecap="round" />
      </g>
      <HangingTag id={id} x={320} y={146} turn={-8} />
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
  /** The trading cards in play, which give The Price is Close a logo of its own. */
  cards?: PriceView["cards"];
  className?: string;
}

export default function PartyLogo({ title, game, cards, className = "" }: PartyLogoProps) {
  const id = useId().replace(/\W/g, "");
  const lines = twoLines(title);
  const art: Record<LogoId, ReactNode> = {
    magic: <SpellBook id={id} />,
    pokemon: <MonsterCard id={id} />,
    wheel: <Wheel id={id} />,
    price: <PriceTag id={id} />,
    quarry: <Quarry id={id} />,
  };
  const logo: LogoId | undefined = cards || game;
  const { x, y, width, gap, maxSize, turn, font, letter, fill, edge } = logo ? LETTERING[logo] : OVAL;
  return (
    <svg viewBox="0 0 360 212" className={className} role="img" aria-label={title} data-logo={logo}>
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
        <linearGradient id={`${id}letters`} x1="0" y1="0.2" x2="0" y2="0.85">
          <stop offset="0" stopColor={fill[0]} />
          <stop offset="1" stopColor={fill[1]} />
        </linearGradient>
      </defs>
      {logo ? art[logo] : <Oval id={id} />}
      <g
        transform={`rotate(${turn} ${x} ${y})`}
        fontFamily={`"${font}", "C059", serif`}
        textAnchor="middle"
        stroke={edge}
        strokeWidth="6"
        strokeLinejoin="round"
        paintOrder="stroke"
      >
        {lines.map((line, i) => {
          const size = Math.min(maxSize, width / (line.length * letter));
          const baseline = y + size * 0.34 + (i - (lines.length - 1) / 2) * gap;
          return (
            <g key={line} fontSize={size}>
              {DEPTH.map((step) => (
                <text key={step} x={x + step * 0.7} y={baseline + step} fill={edge} aria-hidden="true">
                  {line}
                </text>
              ))}
              <text x={x} y={baseline} fill={`url(#${id}letters)`}>
                {line}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
