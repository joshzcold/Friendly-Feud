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

interface BoardTopProps {
  /** The number that matters right now, if there is one. */
  monitor?: MonitorProps;
  /** Says what the number means. */
  label?: string;
  multiplier?: string;
  children: ReactNode;
}

/** The bar across the top of a board: what is going on at the left, the number it is about at the right. */
export function BoardTop({ monitor, label, multiplier, children }: BoardTopProps) {
  return (
    <>
      <div className={css.topText}>{children}</div>
      {monitor && (
        <div className={css.topBox}>
          {(label || multiplier) && (
            <p className={css.monitorLabel}>
              {label}
              {multiplier && <b>{multiplier}</b>}
            </p>
          )}
          <Monitor {...monitor} />
        </div>
      )}
    </>
  );
}
