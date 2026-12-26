import { CSSProperties, ReactNode } from "react";
import css from "./party.module.css";

interface MonitorProps {
  text: string;
  id?: string;
  active?: boolean;
  /** The longest text to leave room for, so the size stays put while a number counts up. */
  reserve?: string;
}

export default function Monitor({ text, id, active = false, reserve = text }: MonitorProps) {
  return (
    <div
      className={css.monitor}
      data-active={active}
      style={{ "--length": Math.max(text.length, reserve.length, 3) } as CSSProperties}
    >
      <span id={id}>{text}</span>
    </div>
  );
}

interface BoardTopProps extends MonitorProps {
  multiplier?: string;
  /** Says what the number means. */
  label?: string;
  children: ReactNode;
}

/** The total above the board with the category and status lines under it. */
export function BoardTop({ multiplier, label, children, ...monitor }: BoardTopProps) {
  return (
    <div className={css.top}>
      <div className={css.topBox}>
        <Monitor {...monitor} />
        {label && <p className={css.monitorLabel}>{label}</p>}
        {multiplier && <span className={css.multiplier}>{multiplier}</span>}
      </div>
      {children}
    </div>
  );
}
