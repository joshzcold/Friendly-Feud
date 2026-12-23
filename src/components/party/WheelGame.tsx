import ControlButton from "@/components/Admin/ControlButton";
import { inputClass, secretClass } from "@/lib/party/styles";
import { GameViewProps, WheelView } from "@/types/party";
import { CSSProperties, FormEvent, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { BoardTop } from "./Monitor";
import css from "./party.module.css";

const SPIN_MS = 3200;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const VOWELS = "AEIOU";

/** Holds back the outcome of a spin until the wheel has stopped turning on screen. */
function useSpin(view: WheelView) {
  const [landed, setLanded] = useState(view.spins);
  const [held, setHeld] = useState(view);
  const spinning = landed !== view.spins;

  useEffect(() => {
    if (landed === view.spins) return;
    const timer = setTimeout(() => setLanded(view.spins), view.spins > landed ? SPIN_MS : 0);
    return () => clearTimeout(timer);
  }, [view.spins, landed]);

  useEffect(() => {
    if (landed === view.spins) setHeld(view);
  }, [view, landed]);

  return { spinning, shown: spinning ? { ...held, wedge: view.wedge, spins: view.spins } : view };
}

function Dial({ view, spinning }: { view: WheelView; spinning: boolean }) {
  const { t } = useTranslation();
  const step = 360 / view.wedges.length;
  const point = (radius: number, degrees: number) => {
    const angle = ((degrees - 90) * Math.PI) / 180;
    return `${(radius * Math.cos(angle)).toFixed(2)} ${(radius * Math.sin(angle)).toFixed(2)}`;
  };
  const labels = { points: "", double: t("Double"), slip: t("Slip"), spill: t("Spill") };
  return (
    <svg viewBox="-112 -118 224 230" className={css.dial} aria-hidden="true">
      <g className={css.dialSpin} style={{ transform: `rotate(${view.spins * 1080 - view.wedge * step}deg)` }}>
        {view.wedges.map((wedge, i) => {
          const from = i * step - step / 2;
          const to = from + step;
          return (
            <g key={i}>
              <path
                className={css[`wedge_${wedge.kind}`]}
                data-alt={i % 2}
                d={`M ${point(46, from)} L ${point(108, from)} A 108 108 0 0 1 ${point(108, to)} L ${point(46, to)} A 46 46 0 0 0 ${point(46, from)} Z`}
              />
              <text transform={`rotate(${i * step}) translate(0 -80)`} className={css.wedgeText}>
                {wedge.kind === "points" ? wedge.value : labels[wedge.kind]}
              </text>
            </g>
          );
        })}
      </g>
      <circle r="40" className={css.hub} />
      {view.phase === "guess" && !spinning && (
        <text className={css.hubText}>{view.wedges[view.wedge].value * (view.double ? 2 : 1)}</text>
      )}
      <path d="M -9 -117 L 9 -117 L 0 -98 Z" className={css.pointer} />
    </svg>
  );
}

export function WheelBoard({ view, players }: GameViewProps<WheelView>) {
  const { t } = useTranslation();
  const { shown, spinning } = useSpin(view);
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? "";
  const wedge = shown.wedges[shown.wedge];

  const message = () => {
    if (spinning) return t("The wheel is spinning");
    if (shown.phase === "ready") return t("Waiting for the host to start");
    if (shown.phase === "done") return t("That was the last puzzle");
    if (shown.phase === "solved") {
      if (shown.winner) return t("{{name}} solved it", { name: nameOf(shown.winner) });
      return shown.event === "solved" ? t("The host solved it") : t("Nobody solved this one");
    }
    if (shown.phase === "guess" && shown.turn) {
      return t("{{name}} guesses a letter for {{points}}", {
        name: nameOf(shown.turn),
        points: wedge.value * (shown.double ? 2 : 1),
      });
    }
    const turn = shown.turn ? t("{{name}} to spin", { name: nameOf(shown.turn) }) : t("No players yet");
    const events: Partial<Record<WheelView["event"], string>> = {
      miss: t("No match"),
      slip: t("Slip, turn lost"),
      spill: t("Spill, round points lost"),
      double: t("The next letter counts double"),
      badsolve: t("Not the right phrase"),
    };
    const event = events[shown.event];
    return event ? `${event}. ${turn}` : turn;
  };

  const longest = Math.max(1, ...shown.words.map((word) => word.length));

  return (
    <div>
      <BoardTop
        text={t("number", { count: shown.bank[shown.turn] ?? 0 })}
        multiplier={shown.double ? `x${t("number", { count: 2 })}` : undefined}
      >
        {shown.hint && <p className={css.caption}>{shown.hint}</p>}
        <p className={css.status} id="wheelStatus" aria-live="polite">
          {message()}
        </p>
      </BoardTop>
      <div className={css.board}>
        <div className={`${css.frame} ${css.wheelFrame}`} data-idle={!spinning}>
          <div className={css.words} id="wheelPhrase" style={{ "--longest": longest } as CSSProperties}>
            {shown.words.map((word, i) => (
              <span key={`${shown.number}-${i}`} className={css.word}>
                {word.map((tile, j) => (
                  <span key={j} className={`${css.slot} ${css.tile} ${tile.hidden ? "" : `${css.open} ${css.flip}`}`}>
                    {tile.char}
                  </span>
                ))}
              </span>
            ))}
          </div>
          <Dial view={shown} spinning={spinning} />
        </div>
      </div>
    </div>
  );
}

export function WheelControls({ view, role, you, move }: GameViewProps<WheelView>) {
  const { t } = useTranslation();
  const { shown, spinning } = useSpin(view);
  const [solution, setSolution] = useState("");
  const host = role === "host";
  const playing = shown.phase === "spin" || shown.phase === "guess";
  const canAct = playing && !spinning && (host || shown.turn === you);

  const solve = (event: FormEvent) => {
    event.preventDefault();
    if (!solution.trim()) return;
    move("solve", { text: solution });
    setSolution("");
  };

  if (view.phase === "ready") return null;

  return (
    <div className="flex flex-col gap-4">
      {host && (
        <div className="flex flex-wrap items-center gap-2">
          {shown.phase === "solved" && (
            <ControlButton id="wheelNext" variant="primary" size="lg" onClick={() => move("next")}>
              {t("Next puzzle")}
            </ControlButton>
          )}
          {playing && (
            <>
              <ControlButton disabled={spinning} onClick={() => move("pass")}>
                {t("Pass the turn")}
              </ControlButton>
              <ControlButton disabled={spinning} onClick={() => move("reveal")}>
                {t("Reveal phrase")}
              </ControlButton>
            </>
          )}
        </div>
      )}
      {host && playing && view.answer && (
        <p className={secretClass}>
          {t("Only you can see this")} <b id="wheelAnswer">{view.answer}</b>
        </p>
      )}
      {canAct && (
        <>
          {!host && shown.phase === "spin" && (
            <h2 className="text-center text-2xl font-bold text-foreground">{t("Your turn")}</h2>
          )}
          {shown.phase === "spin" ? (
            <ControlButton id="wheelSpin" variant="success" size="lg" onClick={() => move("spin")}>
              {t("Spin the wheel")}
            </ControlButton>
          ) : (
            <div>
              <div className={css.keys}>
                {ALPHABET.map((letter) => (
                  <button
                    key={letter}
                    id={`letter${letter}`}
                    className={css.key}
                    data-vowel={VOWELS.includes(letter)}
                    disabled={shown.used.includes(letter)}
                    onClick={() => move("letter", { letter })}
                  >
                    {letter}
                  </button>
                ))}
              </div>
              <small className="text-foreground opacity-80">{t("Vowels pay half")}</small>
            </div>
          )}
          <form className="flex flex-wrap items-center gap-2" onSubmit={solve}>
            <input
              id="wheelSolution"
              className={`${inputClass} flex-1`}
              value={solution}
              maxLength={120}
              aria-label={t("Type the whole phrase")}
              placeholder={t("Type the whole phrase")}
              onChange={(e) => setSolution(e.target.value)}
            />
            <ControlButton id="wheelSolve" type="submit" size="lg">
              {t("Solve")}
            </ControlButton>
          </form>
        </>
      )}
    </div>
  );
}
