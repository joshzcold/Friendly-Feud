import ControlButton, { ControlVariant } from "@/components/Admin/ControlButton";
import { inputClass, secretClass } from "@/lib/party/styles";
import { GameViewProps, QuarryView } from "@/types/party";
import Image from "next/image";
import { CSSProperties, FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { BoardTop } from "./Monitor";
import css from "./party.module.css";

const CLUE_PHASES = ["reading", "open", "answering", "reveal"];

export function QuarryBoard({ view, role, you, players, move }: GameViewProps<QuarryView>) {
  const { t } = useTranslation();
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? "";

  if (view.phase === "ready") {
    return (
      <div className={css.board}>
        <div className={css.frame}>
          <p className={`${css.slot} ${css.open} ${css.question}`}>{t("Waiting for the host to start")}</p>
        </div>
      </div>
    );
  }

  if (view.phase === "board") {
    const canPick = role === "host" || (role === "player" && view.picker === you);
    return (
      <div>
        <div className={css.top}>
          <p className={css.status}>
            {view.picker ? t("{{name}} picks the next gem", { name: nameOf(view.picker) }) : t("The host picks a gem")}
          </p>
        </div>
        <div className={css.board}>
          <div className={`${css.frame} ${css.seams}`}>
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
                    {!gem.mined && <span className={css.badge}>{gem.value}</span>}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const status = () => {
    switch (view.phase) {
      case "reading":
        return t("Get ready to buzz");
      case "open":
        return t("Buzzers are open");
      case "answering":
        return t("{{name}} buzzed in", { name: nameOf(view.buzzed) });
      case "reveal":
        return view.winner ? t("{{name}} got it", { name: nameOf(view.winner) }) : t("Nobody got it");
      case "stake":
        return t("Decide how many points to stake");
      case "dig":
        return t("Write your answer");
      case "judge":
        return t("The host is checking the answers");
      default:
        return t("The quarry is closed");
    }
  };

  const isClue = CLUE_PHASES.includes(view.phase);
  const judging = role === "host" && view.phase === "judge";
  // Phones skip the list while staking and writing so the form stays on screen.
  const writing = view.phase === "stake" || view.phase === "dig";
  const visibleEntries = role === "player" && writing ? [] : (view.entries ?? []);
  const statusLine = (
    <p className={css.status} id="quarryStatus" data-buzzed={view.phase === "answering"} aria-live="polite">
      {status()}
    </p>
  );
  return (
    <div>
      {isClue ? (
        <BoardTop text={t("number", { count: view.value ?? 0 })}>
          <p className={css.caption}>{view.topic}</p>
          {view.motherlode && <p className={css.caption}>{t("Motherlode, double value")}</p>}
          {statusLine}
        </BoardTop>
      ) : (
        <div className={css.top}>
          <p className={css.caption}>{[t("The Last Dig"), view.topic].filter(Boolean).join(" · ")}</p>
          {statusLine}
        </div>
      )}
      <div className={css.board}>
        <div className={`${css.frame} ${css.clueFrame}`}>
          <p className={`${css.slot} ${css.open} ${css.question}`} id={view.question ? "quarryQuestion" : undefined}>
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
                  {role === "host" && view.phase === "judge" && entry.answered && !entry.judged ? (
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
                    {entry.stake ?? "?"}
                  </b>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function QuarryHostControls({ view, move }: GameViewProps<QuarryView>) {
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
  if (view.phase === "ready" || view.phase === "board") return null;
  const unjudged = view.entries?.some((entry) => entry.answered && !entry.judged);
  return (
    <div className="flex flex-col gap-4">
      {view.answer && (
        <p className={secretClass}>
          {t("Only you can see this")} <b>{view.answer}</b>
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {view.phase === "reading" && button("quarryOpen", t("Open the buzzers"), "open")}
        {view.phase === "answering" && (
          <>
            {button("quarryCorrect", t("Correct"), "judge", "success", { correct: true })}
            {button("quarryWrong", t("Wrong"), "judge", "danger", { correct: false })}
          </>
        )}
        {(view.phase === "reading" || view.phase === "open") &&
          button("quarryReveal", t("Reveal Answer"), "reveal", "neutral")}
        {view.phase === "reveal" && button("quarryBack", t("Back to the quarry"), "back")}
        {view.phase === "stake" && button("quarryAsk", t("Show the question"), "ask")}
        {view.phase === "dig" && button("quarryClose", t("Close answers"), "close")}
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

function QuarryPlayerControls({ view, you, move }: GameViewProps<QuarryView>) {
  const { t } = useTranslation();
  const [stake, setStake] = useState("0");
  const [text, setText] = useState("");
  const entry = view.entries?.find((e) => e.id === you);
  const submit = (action: () => void) => (event: FormEvent) => {
    event.preventDefault();
    action();
  };

  if (["reading", "open", "answering"].includes(view.phase)) {
    const lockedOut = view.locked.includes(you);
    return (
      <div className="flex flex-col gap-4">
        <button
          id="quarryBuzz"
          className={css.buzzer}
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
          <span className={view.phase === "open" && !lockedOut ? "sr-only" : ""}>
            {view.buzzed === you ? t("Your answer") : lockedOut ? t("Locked out") : t("Buzz")}
          </span>
        </button>
      </div>
    );
  }
  if (view.phase === "stake" && !entry) {
    return (
      <form className="flex flex-col gap-4" onSubmit={submit(() => move("stake", { amount: Number(stake) }))}>
        <label className="text-center text-2xl font-bold text-foreground" htmlFor="quarryStake">
          {t("Stake {{points}}", { points: stake })}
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
  if (view.phase === "dig" && entry && !entry.answered) {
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
