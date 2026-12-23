import { useId } from "react";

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

export default function PartyLogo({ title, className = "" }: { title: string; className?: string }) {
  const id = useId().replace(/\W/g, "");
  const lines = twoLines(title);
  const size = (line: string) => Math.min(60, 330 / line.length);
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
      <ellipse cx="180" cy="106" rx="174" ry="100" fill={`url(#${id}blue)`} stroke="#000" />
      <ellipse cx="180" cy="106" rx="156" ry="89" fill="none" stroke={`url(#${id}ring)`} strokeWidth="8" />
      <ellipse cx="180" cy="106" rx="141" ry="80" fill="none" stroke="#fff" strokeWidth="3.6" />
      <g transform="rotate(-4.3 180 106)" fontFamily="C059" fontWeight="700" textAnchor="middle">
        {lines.map((line, i) => {
          const y = lines.length === 1 ? 124 : 98 + i * 52;
          return (
            <g key={line} fontSize={size(line)}>
              <text x="183" y={y + 3} fill="#404040">
                {line}
              </text>
              <text x="180" y={y} fill={`url(#${id}gold)`} stroke="#000" strokeWidth="1.2">
                {line}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
