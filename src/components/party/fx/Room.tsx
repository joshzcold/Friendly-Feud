import { SetName } from "./Backdrop";
import css from "./room.module.css";

/** Steps cut into the side of the pit, from the outer edge towards the middle. */
function terrace(edge: number, step: number, rise: number, top: number) {
  const inwards = edge === 0 ? 1 : -1;
  let path = `M ${edge} 90 V ${top}`;
  for (let y = top, x = edge; y < 90; y += rise) {
    x += inwards * step;
    path += ` L ${x} ${y + 0.8} L ${x + inwards * 1.2} ${y + rise}`;
  }
  return `${path} V 90 Z`;
}

function Pit() {
  return (
    <svg viewBox="0 0 160 90" preserveAspectRatio="none" className={css.fill}>
      <path
        className={css.ridge}
        d="M 0 58 L 14 50 L 27 55 L 44 44 L 62 53 L 80 47 L 98 55 L 118 45 L 136 54 L 160 47 V 90 H 0 Z"
      />
      <path className={css.farTerrace} d={`${terrace(0, 11, 11, 22)} ${terrace(160, 11, 11, 28)}`} />
      <path className={css.nearTerrace} d={`${terrace(0, 7, 12, 46)} ${terrace(160, 7, 12, 40)}`} />
      <path className={css.ground} d="M 0 78 L 30 76 L 70 78 L 110 76 L 160 79 V 90 H 0 Z" />
    </svg>
  );
}

function Bricks() {
  return (
    <svg className={css.fill}>
      <defs>
        <pattern id="roomBricks" width="120" height="64" patternUnits="userSpaceOnUse">
          <path className={css.brick} d="M 2 2 H 118 V 30 H 2 Z M 0 34 H 58 V 62 H 0 Z M 62 34 H 120 V 62 H 62 Z" />
          <path className={css.oddBrick} d="M 62 34 H 120 V 62 H 62 Z" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#roomBricks)" />
    </svg>
  );
}

function Table() {
  return (
    <svg className={css.fill}>
      <defs>
        <pattern id="roomCards" width="210" height="270" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)">
          <rect x="20" y="20" width="150" height="210" rx="14" className={css.cardSpot} />
          <path className={css.cardMark} d="M 95 95 L 118 125 L 95 155 L 72 125 Z" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#roomCards)" />
    </svg>
  );
}

/** Fills the page behind a board with the place the game is played in, or the lobby with a plain glow. */
export default function Room({ set }: { set: SetName | "lobby" }) {
  return (
    <div className={`${css.room} ${css[set]}`} data-room={set} aria-hidden="true">
      {set === "quarry" && <Pit />}
      {set === "shop" && <Bricks />}
      {set === "cards" && <Table />}
    </div>
  );
}
