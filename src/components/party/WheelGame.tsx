import ControlButton from "@/components/Admin/ControlButton";
import { inputClass, secretClass } from "@/lib/party/styles";
import { SPIN_MS, useHold } from "@/lib/party/useMoment";
import { GameViewProps, WheelView } from "@/types/party";
import { CSSProperties, FormEvent, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import BoardFrame, { Ending, Podium } from "./fx/BoardFrame";
import { BoardTop } from "./Monitor";
import css from "./party.module.css";
import PowerMeter from "./PowerMeter";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const VOWELS = "AEIOU";
const BULBS = 24;
const RETRY_MS = 2000;

/** Holds back the outcome of a spin until the wheel has stopped turning on screen. */
function useSpin(view: WheelView) {
  const { holding, held } = useHold(view, view.spins, SPIN_MS);
  const spinning = holding && held.number === view.number && view.phase !== "ready";
  return {
    spinning,
    shown: spinning ? { ...held, wedge: view.wedge, turned: view.turned, power: view.power, spins: view.spins } : view,
  };
}

function Dial({ view, spinning }: { view: WheelView; spinning: boolean }) {
  const { t, i18n } = useTranslation();
  const step = 360 / view.wedges.length;
  const point = (radius: number, degrees: number) => {
    const angle = ((degrees - 90) * Math.PI) / 180;
    return `${(radius * Math.cos(angle)).toFixed(2)} ${(radius * Math.sin(angle)).toFixed(2)}`;
  };
  const labels = { points: "", double: t("Double"), slip: t("Slip"), spill: t("Spill") };
  return (
    <svg viewBox="-122 -128 244 252" className={css.dial} id="wheelDial" data-spinning={spinning} aria-hidden="true">
      <circle r="115" className={css.rim} />
      <g className={css.dialSpin} style={{ transform: `rotate(${view.turned * step}deg)` }}>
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
      {Array.from({ length: BULBS }, (_, i) => (
        <circle
          key={i}
          r="3"
          transform={`rotate(${(i * 360) / BULBS}) translate(0 -114.5)`}
          className={css.bulb}
          style={{ "--bulb": i % 4 } as CSSProperties}
        />
      ))}
      <circle r="40" className={css.hub} />
      {!spinning && view.phase !== "guess" && (
        <path
          className={css.star}
          d="M 0 -25 L 6.2 -8.5 L 23.8 -7.7 L 10 3.2 L 14.7 20.2 L 0 10.5 L -14.7 20.2 L -10 3.2 L -23.8 -7.7 L -6.2 -8.5 Z"
        />
      )}
      {spinning && view.power >= 0 && (
        <text className={css.hubText} id="spinPower">
          {new Intl.NumberFormat(i18n.language, { style: "percent" }).format(view.power / 100)}
        </text>
      )}
      {view.phase === "guess" && !spinning && (
        <text className={css.hubText}>{view.wedges[view.wedge].value * (view.double ? 2 : 1)}</text>
      )}
      <path d="M -11 -126 L 11 -126 L 0 -100 Z" className={css.pointer} />
    </svg>
  );
}

export function WheelBoard({ view, room, codeHidden, role, you, players }: GameViewProps<WheelView>) {
  const { t } = useTranslation();
  const { shown, spinning } = useSpin(view);
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? "";
  const wedge = shown.wedges[shown.wedge];

  const mine = role === "player" && shown.turn === you && !spinning;
  const away = players.some((player) => player.id === shown.turn && !player.connected);

  const message = () => {
    if (spinning) return t("The wheel is spinning");
    if (shown.phase === "ready") {
      return role === "host" ? t("Start when everyone has joined") : t("Waiting for the host to start");
    }
    if (shown.phase === "solved") {
      const bank = shown.bank[shown.winner];
      if (shown.winner && bank !== undefined) {
        return t("{{name}} solved it: {{points}} + {{bonus}} bonus", {
          name: nameOf(shown.winner),
          points: t("number", { count: bank }),
          bonus: t("number", { count: shown.solveBonus }),
        });
      }
      if (shown.winner) return t("{{name}} solved it", { name: nameOf(shown.winner) });
      return shown.event === "solved" ? t("The host solved it") : t("Nobody solved this one");
    }
    if (away) return t("{{name}} is away, so the host can pass the turn", { name: nameOf(shown.turn) });
    if (shown.phase === "guess" && shown.turn) {
      const points = t("number", { count: wedge.value * (shown.double ? 2 : 1) });
      return mine
        ? t("Your turn: guess a letter for {{points}}", { points })
        : t("{{name}} guesses a letter for {{points}}", { name: nameOf(shown.turn), points });
    }
    const invitation = codeHidden ? t("Waiting for players") : t("Join with room code {{room}}", { room });
    let turn = shown.turn ? t("{{name}} to spin", { name: nameOf(shown.turn) }) : invitation;
    if (mine) turn = t("Your turn: spin the wheel");
    const events: Partial<Record<WheelView["event"], string>> = {
      miss: t("No {{letter}}", { letter: shown.letter }),
      slip: t("Slip, turn lost"),
      spill: t("Spill, round points lost"),
      double: t("The next letter counts double"),
      badsolve: t("Not the right phrase"),
    };
    const event = events[shown.event];
    return event ? `${event}. ${turn}` : turn;
  };

  const longest = Math.max(1, ...shown.words.map((word) => word.length));
  const starts = shown.words.map((_, i) => shown.words.slice(0, i).reduce((sum, word) => sum + word.length, 0));

  if (shown.phase === "done") {
    return (
      <BoardFrame set="wheel" className={css.ending} head={<Ending players={players} you={you} id="wheelStatus" />}>
        <Podium players={players} />
      </BoardFrame>
    );
  }

  const myMove = mine && (shown.phase === "spin" || shown.phase === "guess");
  const board = shown.words.flat().map((tile) => tile.char);
  const head = (
    <BoardTop
      monitor={shown.turn ? { text: t("number", { count: shown.bank[shown.turn] ?? 0 }) } : undefined}
      label={t("This round")}
      multiplier={shown.double ? `x${t("number", { count: 2 })}` : undefined}
    >
      {shown.hint && <p className={css.caption}>{shown.hint}</p>}
      <p className={css.status} id="wheelStatus" aria-live="polite">
        <span
          key={`${view.spins}-${shown.used.length}-${shown.event}`}
          className={css.statusText}
          data-bad={["miss", "badsolve", "slip", "spill"].includes(shown.event)}
        >
          {message()}
        </span>
      </p>
    </BoardTop>
  );

  return (
    <BoardFrame
      set="wheel"
      className={shown.words.length ? css.wheelFrame : css.wheelAlone}
      head={head}
      tone={myMove ? "go" : undefined}
    >
      {shown.words.length > 0 && (
        <div>
          <div className={css.words} id="wheelPhrase" style={{ "--longest": longest } as CSSProperties}>
            {shown.words.map((word, i) => (
              <span key={`${shown.number}-${i}`} className={css.word}>
                {word.map((tile, j) => (
                  <span
                    key={j}
                    className={`${css.slot} ${css.tile} ${tile.hidden ? "" : `${css.open} ${css.turnOver}`}`}
                    style={{ "--order": starts[i] + j } as CSSProperties}
                  >
                    {tile.char}
                  </span>
                ))}
              </span>
            ))}
          </div>
          {shown.used.length > 0 && shown.phase !== "solved" && (
            <p className={css.used} id="wheelUsed" aria-label={t("Letters guessed so far")}>
              {shown.used.map((letter) => (
                <span key={letter} data-last={letter === shown.letter} data-missed={!board.includes(letter)}>
                  {letter}
                </span>
              ))}
            </p>
          )}
        </div>
      )}
      <Dial view={shown} spinning={spinning} />
    </BoardFrame>
  );
}

export function WheelControls({ view, role, you, move }: GameViewProps<WheelView>) {
  const { t } = useTranslation();
  const { shown, spinning } = useSpin(view);
  const [solution, setSolution] = useState("");
  const [tapped, setTapped] = useState(-1);
  useEffect(() => {
    if (tapped < 0) return;
    // A letter that got through has replaced the keys by now, so this only frees them if it was lost.
    const timer = setTimeout(() => setTapped(-1), RETRY_MS);
    return () => clearTimeout(timer);
  }, [tapped]);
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
          {shown.phase === "spin" ? (
            host ? (
              <ControlButton id="wheelSpin" variant="success" size="lg" onClick={() => move("spin")}>
                {t("Spin the wheel")}
              </ControlButton>
            ) : (
              <PowerMeter key={view.spins} view={view} onStop={(power) => move("spin", { power })} />
            )
          ) : (
            <div>
              <div className={css.keys}>
                {ALPHABET.map((letter) => (
                  <button
                    key={letter}
                    id={`letter${letter}`}
                    className={css.key}
                    data-vowel={VOWELS.includes(letter)}
                    disabled={shown.used.includes(letter) || tapped === view.spins}
                    onClick={() => {
                      setTapped(view.spins);
                      move("letter", { letter });
                    }}
                  >
                    {letter}
                  </button>
                ))}
              </div>
              <small className="opacity-80">{t("Vowels pay half")}</small>
            </div>
          )}
          <form className="flex flex-wrap items-center gap-2" onSubmit={solve}>
            <input
              id="wheelSolution"
              className={`${inputClass} flex-1`}
              value={solution}
              maxLength={120}
              aria-label={t("Type the whole phrase")}
              placeholder={t("Whole phrase")}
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
