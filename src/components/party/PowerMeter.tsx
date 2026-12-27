import ControlButton from "@/components/Admin/ControlButton";
import { WheelView } from "@/types/party";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import css from "./party.module.css";

const BARS = 20;
const SWEEP_MS = 600;
/** Long enough that a second tap on a letter does not stop the meter that replaces the keys. */
const ARM_MS = 500;
const RETRY_MS = 2000;

interface PowerMeterProps {
  view: WheelView;
  onStop: (power: number) => void;
}

const SYMBOLS = { points: "", double: "×2", slip: "↷", spill: "✕" };

/**
 * A bar that fills up and empties one light at a time. Stopping it picks the power of the spin.
 * Under it are the wedges that each power would reach, matching travel() in backend/party/wheel.go.
 */
export default function PowerMeter({ view, onStop }: PowerMeterProps) {
  const { t, i18n } = useTranslation();
  const count = view.wedges.length;
  const targets = view.wedges.map((_, i) => (((-view.turned - i) % count) + count) % count);
  const [level, setLevel] = useState(0);
  const [armed, setArmed] = useState(false);
  const [stopped, setStopped] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setArmed(true), ARM_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (stopped) {
      // The meter is replaced as soon as the wheel turns, so it only runs again if the spin never got through.
      const timer = setTimeout(() => setStopped(false), RETRY_MS);
      return () => clearTimeout(timer);
    }
    const start = performance.now();
    let frame = requestAnimationFrame(function sweep(now) {
      const position = (Math.max(0, now - start) / SWEEP_MS) % 2;
      setLevel(Math.round(BARS * (position > 1 ? 2 - position : position)));
      frame = requestAnimationFrame(sweep);
    });
    return () => cancelAnimationFrame(frame);
  }, [stopped]);

  const stop = useCallback(() => {
    if (!armed || stopped) return;
    setStopped(true);
    onStop((level * 100) / BARS);
  }, [armed, stopped, level, onStop]);

  return (
    <div className="flex flex-col gap-3" id="powerMeter" data-stopped={stopped}>
      <div className={css.power} aria-hidden="true">
        <div className={css.powerScale}>
          <div className={css.powerBars}>
            {Array.from({ length: BARS }, (_, i) => (
              <span key={i} data-lit={i < level} data-zone={i < BARS / 2 ? "low" : i < BARS * 0.8 ? "mid" : "high"} />
            ))}
          </div>
          <div className={css.powerTargets} id="powerTargets">
            {targets.map((index) => (
              <span key={index} data-kind={view.wedges[index].kind} data-alt={index % 2}>
                {SYMBOLS[view.wedges[index].kind] || view.wedges[index].value}
              </span>
            ))}
          </div>
        </div>
        <b id="powerLevel">{new Intl.NumberFormat(i18n.language, { style: "percent" }).format(level / BARS)}</b>
      </div>
      <ControlButton
        id="wheelSpin"
        variant="success"
        size="lg"
        className="min-h-16 touch-manipulation select-none"
        disabled={!armed || stopped}
        onPointerDown={stop}
        onClick={stop}
      >
        {t("Stop the power and spin")}
      </ControlButton>
    </div>
  );
}
