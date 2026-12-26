import ControlButton, { ControlVariant } from "@/components/Admin/ControlButton";
import { inputClass, secretClass } from "@/lib/party/styles";
import { GameViewProps, QuarryView } from "@/types/party";
import Image from "next/image";
import { CSSProperties, FormEvent, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import BoardFrame, { Ending, Podium } from "./fx/BoardFrame";
import { BoardTop } from "./Monitor";
import css from "./party.module.css";

const CLUE_PHASES = ["reading", "open", "answering", "reveal"];

const GEM_COLORS = ["#22c55e", "#3b82f6", "#a855f7", "#f59e0b", "#ef4444"];

function GemArt({ color, delay }: { color: string; delay: number }) {
  return (
    <svg viewBox="-13 -10 26 24" className={css.gemArt} aria-hidden="true">
      <path
        d="M -7 -8 H 7 L 12 -1 L 0 12 L -12 -1 Z"
        fill={color}
        stroke="#000"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M -7 -8 H 7 L 4.5 -1 H -4.5 Z" fill="#fff" fillOpacity="0.45" />
      <path d="M -12 -1 H -4.5 L 0 12 Z" fill="#fff" fillOpacity="0.2" />
      <path d="M 12 -1 H 4.5 L 0 12 Z" fillOpacity="0.2" />
      <path
        className={css.glint}
        style={{ animationDelay: `${delay}s` }}
        d="M -6 -10 Q -5.5 -6.5 -2 -6 Q -5.5 -5.5 -6 -2 Q -6.5 -5.5 -10 -6 Q -6.5 -6.5 -6 -10 Z"
        fill="#fff"
      />
    </svg>
  );
}

const isEmpty = (view: QuarryView) => view.seams.every((seam) => seam.gems.every((gem) => gem.mined));

export function QuarryBoard({ view, role, you, players, move }: GameViewProps<QuarryView>) {
  const { t } = useTranslation();
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? "";

  if (view.phase === "ready") {
    return (
      <BoardFrame>
        <p className={`${css.slot} ${css.open} ${css.question}`}>{t("Waiting for the host to start")}</p>
      </BoardFrame>
    );
  }

  if (view.phase === "done") {
    return (
      <div>
        <Ending players={players} you={you} id="quarryStatus" />
        <BoardFrame>
          <Podium players={players} />
        </BoardFrame>
      </div>
    );
  }

  if (view.phase === "board") {
    const mine = role === "player" && view.picker === you;
    let next = view.picker
      ? t("{{name}} picks the next gem", { name: nameOf(view.picker) })
      : t("The host picks a gem");
    if (isEmpty(view)) next = t("The quarry is empty. Time for the Last Dig!");
    else if (mine) next = t("Your turn: pick a gem");
    const canPick = role === "host" || (role === "player" && view.picker === you);
    return (
      <div>
        <div className={css.top}>
          <p className={css.status} data-mine={mine && !isEmpty(view)}>
            {next}
          </p>
        </div>
        <BoardFrame className={css.seams} data-watching={role === "player" && !mine}>
          {view.seams.map((seam, s) => (
            <div key={s} className={css.seam} style={{ "--gems": seam.gems.length } as CSSProperties}>
              <h3 className={`${css.slot} ${css.open}`}>{seam.name}</h3>
              {seam.gems.map((gem, g) => (
                <button
                  key={g}
                  id={`gem${s}-${g}`}
                  className={`${css.slot} ${css.gem}`}
                  disabled={gem.mined || !canPick}
                  data-mined={gem.mined}
                  aria-label={`${seam.name} ${gem.value}`}
                  onClick={() => move("pick", { seam: s, gem: g })}
                >
                  {!gem.mined && (
                    <>
                      <GemArt color={GEM_COLORS[g % GEM_COLORS.length]} delay={(s + g) * 0.35} />
                      <span className={css.gemValue}>{gem.value}</span>
                    </>
                  )}
                </button>
              ))}
            </div>
          ))}
        </BoardFrame>
      </div>
    );
  }

  const entry = view.entries?.find((e) => e.id === you);
  const status = () => {
    switch (view.phase) {
      case "reading":
        return t("Get ready to buzz");
      case "open":
        return t("Buzzers are open");
      case "answering":
        return view.buzzed === you
          ? t("You are in! Say your answer")
          : t("{{name}} buzzed in", { name: nameOf(view.buzzed) });
      case "reveal":
        return view.winner ? t("{{name}} got it", { name: nameOf(view.winner) }) : t("Nobody got it");
      case "stake":
        return entry ? t("Waiting for the others") : t("Decide how many points to stake");
      case "dig":
        if (role === "player" && !entry) return t("You sat this one out");
        return entry?.answered ? t("Waiting for the others") : t("Write your answer");
      default:
        return view.answer && role !== "host" ? t("The answer") : t("The host is checking the answers");
    }
  };

  const isClue = CLUE_PHASES.includes(view.phase);
  const judging = role === "host" && view.phase === "judge";
  // Phones skip the list while staking and writing so the form stays on screen.
  const writing = view.phase === "stake" || view.phase === "dig";
  const visibleEntries = role === "player" && writing ? [] : (view.entries ?? []);
  const statusLine = (
    <p
      className={css.status}
      id="quarryStatus"
      data-buzzed={view.phase === "answering"}
      data-mine={role === "player" && view.buzzed === you && view.phase === "answering"}
      aria-live="polite"
    >
      {status()}
    </p>
  );
  return (
    <div>
      {isClue ? (
        <BoardTop text={t("number", { count: view.value ?? 0 })}>
          <p className={css.caption}>
            {view.topic}
            {role === "player" && ` · ${t("number", { count: view.value ?? 0 })}`}
          </p>
          {view.motherlode && <p className={css.caption}>{t("Motherlode, double value")}</p>}
          {statusLine}
        </BoardTop>
      ) : (
        <div className={css.top}>
          <p className={css.caption}>{[t("The Last Dig"), view.topic].filter(Boolean).join(" · ")}</p>
          {statusLine}
        </div>
      )}
      <BoardFrame className={css.clueFrame} data-judging={judging}>
        <p
          className={`${css.slot} ${css.open} ${css.question} ${css.unearth}`}
          id={view.question ? "quarryQuestion" : undefined}
        >
          {view.question || view.topic || t("The Last Dig")}
        </p>
        {view.answer && role !== "host" && <p className={`${css.slot} ${css.answer} ${css.flip}`}>{view.answer}</p>}
        {visibleEntries.length > 0 && (
          <ul className={`${css.rows} ${judging ? css.judging : ""}`}>
            {visibleEntries.map((entry) => (
              <li key={entry.id} className={`${css.slot} ${entry.judged ? css.open : ""}`}>
                <span>
                  {nameOf(entry.id)}
                  {entry.answer && `: ${entry.answer}`}
                </span>
                {judging && entry.answered && entry.judged && (
                  <ControlButton size="sm" onClick={() => move("unscore", { id: entry.id })}>
                    {t("Undo")}
                  </ControlButton>
                )}
                {judging && entry.answered && !entry.judged ? (
                  <div className={css.judge}>
                    <ControlButton
                      variant="success"
                      size="sm"
                      onClick={() => move("score", { id: entry.id, correct: true })}
                    >
                      {t("Correct")}
                    </ControlButton>
                    <ControlButton
                      variant="danger"
                      size="sm"
                      onClick={() => move("score", { id: entry.id, correct: false })}
                    >
                      {t("Wrong")}
                    </ControlButton>
                  </div>
                ) : (
                  entry.answered && entry.answer === undefined && <small>✓</small>
                )}
                <b data-result={entry.judged ? (entry.correct ? "right" : "wrong") : undefined}>
                  {entry.stake === undefined ? "?" : t("number", { count: entry.stake })}
                </b>
              </li>
            ))}
          </ul>
        )}
      </BoardFrame>
    </div>
  );
}

function QuarryHostControls({ view, players, move }: GameViewProps<QuarryView>) {
  const { t } = useTranslation();
  const button = (
    id: string,
    label: string,
    name: string,
    variant: ControlVariant = "primary",
    payload?: Record<string, unknown>
  ) => (
    <ControlButton id={id} variant={variant} size="lg" onClick={() => move(name, payload)}>
      {label}
    </ControlButton>
  );
  if (view.phase === "board" && isEmpty(view))
    return button("quarryFinale", t("Start the Last Dig"), "goto", "warning", { round: 1 });
  if (["ready", "board", "done"].includes(view.phase)) return null;
  const entryOf = (id: string) => view.entries?.find((entry) => entry.id === id);
  const missing = players.filter(({ id, connected }) => {
    if (view.phase === "stake") return connected && !entryOf(id);
    return view.phase === "dig" && entryOf(id) && !entryOf(id)?.answered;
  });
  const sure = () => !missing.length || window.confirm(t("Some players are not ready yet. Go on without them?"));
  const unjudged = view.entries?.some((entry) => entry.answered && !entry.judged);
  return (
    <div className="flex flex-col gap-4">
      {view.answer && (
        <p className={secretClass}>
          {view.phase === "reveal" ? t("The answer") : t("Only you can see this")} <b>{view.answer}</b>
        </p>
      )}
      {missing.length > 0 && (
        <p id="quarryMissing">
          {t("Still waiting for {{names}}", { names: missing.map((player) => player.name).join(", ") })}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {view.phase === "reading" && button("quarryOpen", t("Open the buzzers"), "open")}
        {view.phase === "answering" && (
          <>
            {button("quarryCorrect", t("Correct"), "judge", "success", { correct: true })}
            {button("quarryWrong", t("Wrong"), "judge", "danger", { correct: false })}
            {button("quarryRelease", t("Release the buzzer"), "release", "neutral")}
          </>
        )}
        {(view.phase === "reading" || view.phase === "open") &&
          button("quarryReveal", t("Reveal Answer"), "reveal", "neutral")}
        {view.phase === "reveal" && button("quarryBack", t("Back to the quarry"), "back")}
        {view.canUndo && button("quarryUndo", t("Undo the last judgement"), "undo", "neutral")}
        {view.phase === "stake" && (
          <ControlButton id="quarryAsk" variant="primary" size="lg" onClick={() => sure() && move("ask")}>
            {t("Show the question")}
          </ControlButton>
        )}
        {view.phase === "dig" && (
          <ControlButton id="quarryClose" variant="primary" size="lg" onClick={() => sure() && move("close")}>
            {t("Close answers")}
          </ControlButton>
        )}
        {view.phase === "judge" && (
          <ControlButton
            id="quarryFinish"
            variant="primary"
            size="lg"
            disabled={unjudged}
            onClick={() => move("finish")}
          >
            {t("Finish")}
          </ControlButton>
        )}
      </div>
    </div>
  );
}

const DRAFT_MS = 300;

function QuarryPlayerControls({ view, you, players, move }: GameViewProps<QuarryView>) {
  const { t } = useTranslation();
  const [stake, setStake] = useState("0");
  const [text, setText] = useState("");
  const entry = view.entries?.find((e) => e.id === you);
  const writing = view.phase === "dig" && entry && !entry.answered;
  // The host may close the answers at any time, so the server always knows what has been typed.
  useEffect(() => {
    if (!writing || !text) return;
    const timer = setTimeout(() => move("draft", { text }), DRAFT_MS);
    return () => clearTimeout(timer);
  }, [text, writing]);
  const submit = (action: () => void) => (event: FormEvent) => {
    event.preventDefault();
    action();
  };

  if (["reading", "open", "answering"].includes(view.phase)) {
    const lockedOut = view.locked.includes(you);
    const mine = view.buzzed === you;
    let label = view.phase === "reading" ? t("Get ready to buzz") : t("Buzz");
    if (mine) label = t("Your answer");
    else if (lockedOut) label = t("Locked out");
    else if (view.buzzed) label = t("{{name}} is answering", { name: players.find((p) => p.id === view.buzzed)?.name });
    return (
      <div className="flex flex-col gap-4">
        <button
          id="quarryBuzz"
          className={css.buzzer}
          data-mine={mine}
          disabled={view.phase !== "open" || lockedOut}
          onClick={() => move("buzz")}
        >
          <Image
            src={view.phase === "open" && !lockedOut ? "/buzz.svg" : "/buzzed.svg"}
            width={320}
            height={215}
            alt=""
            priority
          />
          <span className={view.phase === "open" && !lockedOut ? "sr-only" : ""}>{label}</span>
        </button>
      </div>
    );
  }
  if (view.phase === "stake" && !entry) {
    return (
      <form className="flex flex-col gap-4" onSubmit={submit(() => move("stake", { amount: Number(stake) }))}>
        <label className="text-center text-2xl font-bold text-foreground" htmlFor="quarryStake">
          {t("Stake {{points}}", { points: t("number", { count: Number(stake) }) })}
        </label>
        <input
          id="quarryStake"
          type="range"
          min={0}
          max={view.stakeLimit}
          step={50}
          value={stake}
          onChange={(e) => setStake(e.target.value)}
        />
        <ControlButton id="quarryStakeSend" type="submit" variant="primary" size="lg">
          {t("Lock it in")}
        </ControlButton>
      </form>
    );
  }
  if (entry && (view.phase === "stake" || (view.phase === "dig" && entry.answered))) {
    return (
      <p className="text-center text-3xl font-bold text-foreground" id="quarryMine">
        {t("You staked {{points}}", { points: t("number", { count: entry.stake ?? 0 }) })}
        {entry.answer && <span className="block text-2xl">{entry.answer}</span>}
      </p>
    );
  }
  if (writing) {
    return (
      <form className="flex flex-col gap-4" onSubmit={submit(() => text.trim() && move("answer", { text }))}>
        <input
          id="quarryAnswer"
          className={inputClass}
          maxLength={100}
          value={text}
          aria-label={t("Your answer")}
          placeholder={t("Your answer")}
          onChange={(e) => setText(e.target.value)}
        />
        <ControlButton id="quarryAnswerSend" type="submit" variant="primary" size="lg">
          {t("Lock it in")}
        </ControlButton>
      </form>
    );
  }
  return null;
}

export function QuarryControls(props: GameViewProps<QuarryView>) {
  return props.role === "host" ? <QuarryHostControls {...props} /> : <QuarryPlayerControls {...props} />;
}
