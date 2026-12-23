import { CSSProperties, ReactNode } from "react";
import css from "./party.module.css";

interface MonitorProps {
  text: string;
  id?: string;
  active?: boolean;
}

export default function Monitor({ text, id, active = false }: MonitorProps) {
  return (
    <div className={css.monitor} data-active={active} style={{ "--length": Math.max(text.length, 3) } as CSSProperties}>
      <span id={id}>{text}</span>
    </div>
  );
}

interface BoardTopProps extends MonitorProps {
  multiplier?: string;
  children: ReactNode;
}

/** The total above the board with the category and status lines under it. */
export function BoardTop({ multiplier, children, ...monitor }: BoardTopProps) {
  return (
    <div className={css.top}>
      <div className={css.topBox}>
        <Monitor {...monitor} />
        {multiplier && <span className={css.multiplier}>{multiplier}</span>}
      </div>
      {children}
    </div>
  );
}
