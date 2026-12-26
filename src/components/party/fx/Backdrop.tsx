import { PartyState } from "@/types/party";
import css from "./fx.module.css";

export type SetName = "wheel" | "shop" | "cards" | "quarry";

export function setFor(state: PartyState): SetName {
  if (state.game !== "price") return state.game;
  return state.view.cards ? "cards" : "shop";
}

const WIDTH = 100;
const BAND = 20;

/** The rough upper edge of one layer of rock, closed along the bottom of the drawing. */
function layer(index: number, bottom: number) {
  let path = `M 0 ${bottom}`;
  for (let x = 0; x <= WIDTH; x += 4) {
    const y = index * BAND + 1.6 * Math.sin(x * 0.35 + index * 2.1) + 0.9 * Math.sin(x * 1.3 + index * 4.7);
    path += ` L ${x} ${y.toFixed(2)}`;
  }
  return `${path} L ${WIDTH} ${bottom} Z`;
}

/** What a game's board stands in front of. The colors come from the theme. */
export default function Backdrop({ set, layers = 5 }: { set: SetName; layers?: number }) {
  if (set === "quarry") {
    const bottom = layers * BAND;
    return (
      <svg viewBox={`0 0 ${WIDTH} ${bottom}`} preserveAspectRatio="none" className={css.rock} aria-hidden="true">
        {Array.from({ length: layers - 1 }, (_, i) => (
          <path key={i} d={layer(i + 1, bottom)} />
        ))}
      </svg>
    );
  }
  return <div className={css[set]} aria-hidden="true" />;
}
