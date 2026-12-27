import { PartyState } from "@/types/party";
import { useEffect, useRef, useState } from "react";

export const SPIN_MS = 3200;
const CALM_MS = 2600;

export type Mood = "idle" | "happy" | "sad" | "tense" | "party" | "meh" | "wow" | "shock" | "star";

/** The prices, in cents, at which the characters grow more amazed, and how they look below and above each one. */
const HEAT_STEPS = [4000, 10000, 30000, 100000];
const HEAT_MOODS: Mood[] = ["meh", "happy", "wow", "shock", "star"];
const heatOf = (cents: number) => HEAT_STEPS.filter((step) => cents >= step).length;

export interface Moment {
  id: number;
  name: string;
  /** How far a price has climbed, from 0 to 4. Only set while one is being revealed. */
  heat?: number;
}

const CALM: Moment = { id: 0, name: "" };

const MOODS: Record<string, Mood> = {
  spin: "tense",
  roll: "tense",
  buzz: "tense",
  land: "happy",
  double: "happy",
  right: "happy",
  lock: "happy",
  wrong: "sad",
  slip: "sad",
  spill: "sad",
  win: "party",
  motherlode: "party",
};

export function moodOf({ name, heat }: Moment): Mood {
  if (name && heat !== undefined && (heat > 0 || name !== "roll")) return HEAT_MOODS[heat];
  return MOODS[name] ?? "idle";
}

export const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Dearer items take longer to count up. */
export const rollMs = (cents: number) => (reducedMotion() ? 0 : 1600 + heatOf(cents) * 600);

// The price grows by a steady percentage, so each step up takes its fair share of the time.
const rollValue = (cents: number, progress: number) =>
  cents > 100 ? 100 * (cents / 100) ** progress : cents * progress;
const rollProgress = (cents: number, target: number) => Math.log(cents / 100) / Math.log(target / 100);

/** Keeps the previous value on show for a while each time `token` goes up. */
export function useHold<T>(value: T, token: number, ms: number) {
  const [landed, setLanded] = useState(token);
  const [held, setHeld] = useState(value);
  const holding = landed !== token;

  useEffect(() => {
    if (landed === token) return;
    const timer = setTimeout(() => setLanded(token), token > landed ? ms : 0);
    return () => clearTimeout(timer);
  }, [token, landed, ms]);

  useEffect(() => {
    if (landed === token) setHeld(value);
  }, [value, landed, token]);

  return { holding, held };
}

/** True for a moment after `step` changes, so a double click on one button cannot press the one that replaces it. */
export function useSettling(step: string, ms = 600) {
  const [settled, setSettled] = useState(step);
  useEffect(() => {
    if (settled === step) return;
    const timer = setTimeout(() => setSettled(step), ms);
    return () => clearTimeout(timer);
  }, [step, settled, ms]);
  return settled !== step;
}

/** The state without the outcome of a spin or a reveal until its animation has finished. */
export function useSettled(state: PartyState | null) {
  let token = 0;
  if (state?.game === "wheel") token = state.view.spins;
  if (state?.game === "price" && state.view.phase === "reveal") token = 1;
  const { holding, held } = useHold(state, token, state?.game === "price" ? rollMs(state.view.cents ?? 0) : SPIN_MS);
  if (!state || !held || !holding || held.room !== state.room) return state;
  // Moving on to another round ends the wait.
  return roundOf(held) === roundOf(state) ? held : state;
}

function plan(state: PartyState): { now: string; later?: string; after?: number; cents?: number } {
  const { name } = state.cue;
  if (state.game === "wheel" && name === "spin") {
    return { now: "spin", later: state.view.event || "land", after: SPIN_MS };
  }
  if (state.game === "price" && name === "right") {
    const spotOn = state.view.results?.some((result) => result.bonus);
    const cents = state.view.cents ?? 0;
    return { now: "roll", later: spotOn ? "win" : "right", after: rollMs(cents), cents };
  }
  return { now: name };
}

const roundOf = (state: PartyState) => (state.game === "quarry" ? 0 : state.view.number);

/** Turns the server's cues into things to react to, skipping whatever happened before joining or while offline. */
export function useMoment(state: PartyState | null, connected: boolean) {
  const [moment, setMoment] = useState(CALM);
  const lastSeq = useRef<number | null>(null);
  const missed = useRef<PartyState | null>(null);
  const latest = useRef(state);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    latest.current = state;
    if (!connected) {
      missed.current = state;
      lastSeq.current = null;
      return;
    }
    if (!state || state === missed.current) return;
    const first = lastSeq.current === null;
    const changed = lastSeq.current !== state.cue.seq;
    lastSeq.current = state.cue.seq;
    if (first || !changed || !state.cue.name) return;

    const show = (name: string, heat?: number) => setMoment((old) => ({ id: old.id + 1, name, heat }));
    const { now, later, after = 0, cents } = plan(state);
    const heat = cents === undefined ? undefined : heatOf(cents);
    timers.current.forEach(clearTimeout);
    timers.current = [setTimeout(() => setMoment((old) => ({ id: old.id, name: "" })), after + CALM_MS)];
    show(now, heat === undefined ? undefined : 0);
    if (cents !== undefined) {
      HEAT_STEPS.slice(0, heat).forEach((step, i) => {
        const climb = () => setMoment((old) => (old.name === "roll" ? { ...old, heat: i + 1 } : old));
        timers.current.push(setTimeout(climb, after * rollProgress(step, cents)));
      });
    }
    if (later) {
      const round = roundOf(state);
      timers.current.push(
        setTimeout(() => {
          const current = latest.current;
          if (current && roundOf(current) === round && current.view.phase !== "ready") show(later, heat);
        }, after)
      );
    }
  }, [state, connected]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  return moment;
}

/** Counts up to `target` when it appears, but not when it was already there on arrival. */
export function useRollUp(target: number | undefined) {
  const [seen, setSeen] = useState(target);
  const [progress, setProgress] = useState(1);
  const [live, setLive] = useState(false);
  if (seen !== target) {
    setSeen(target);
    const start = seen === undefined && target !== undefined && !reducedMotion();
    setLive(start);
    setProgress(start ? 0 : 1);
  }

  const ms = rollMs(target ?? 0);

  useEffect(() => {
    if (!live) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const next = Math.min(1, Math.max(0, now - start) / ms);
      setProgress(next);
      if (next < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [live, target, ms]);

  const value = progress < 1 ? rollValue(target ?? 0, progress) : (target ?? 0);
  return { value, live, ms };
}
