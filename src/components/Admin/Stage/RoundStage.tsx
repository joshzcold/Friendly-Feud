import ControlButton from "@/components/Admin/ControlButton";
import HideGameQuestions from "@/components/Admin/HideGameQuestions";
import { AdminControls } from "@/components/Admin/types";
import { getTeamDisplayName } from "@/lib/utils";
import { Game } from "@/types/game";
import { BellRing, Check, Eye, EyeOff, Minus, Plus, RotateCcw, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

interface RoundStageProps extends AdminControls {
  pointsGiven: boolean;
  setPointsGiven: (given: boolean) => void;
}

interface FirstBuzz {
  team: number | null;
  name: string;
}

function getFirstBuzz(game: Game): FirstBuzz | null {
  const buzz = game.buzzed?.[0];
  if (!buzz) return null;
  const player = buzz.id ? game.registeredPlayers[buzz.id] : undefined;
  return { team: player?.team ?? buzz.team ?? null, name: player?.name ?? "" };
}

interface TeamPanelProps extends RoundStageProps {
  team: number;
  firstBuzz: FirstBuzz | null;
}

function TeamPanel({ game, updateGame, send, team, pointsGiven, setPointsGiven, firstBuzz }: TeamPanelProps) {
  const { t } = useTranslation();
  const teamData = game.teams[team];
  const teamName = getTeamDisplayName(teamData.name, team, t);
  const roundPoints = game.point_tracker[game.round] ?? 0;
  const buzzedFirst = firstBuzz?.team === team;

  return (
    <div
      className={`flex flex-col items-center gap-3 rounded-2xl border-4 bg-secondary-300 p-4 transition-all ${
        buzzedFirst ? "border-warning-500 shadow-lg ring-4 ring-warning-200" : "border-transparent"
      }`}
    >
      <div className="flex h-7 items-center">
        {buzzedFirst && (
          <span className="flex animate-pulse flex-row items-center gap-1 rounded-full bg-warning-500 px-3 py-1 text-sm font-bold text-black">
            <BellRing size={16} />
            {firstBuzz?.name ? firstBuzz.name : t("Buzzed first")}
          </span>
        )}
      </div>
      <p className="w-full break-words text-center text-xl font-bold uppercase text-foreground" title={teamName}>
        {teamName}
      </p>
      <div
        className="font-oswald flex w-full items-center justify-center rounded-lg border-8 border-black bg-gradient-to-tr from-primary-900 to-primary-500 py-2"
        aria-label={t("Team score")}
      >
        <span id={`adminTeam${team}Score`} className="text-5xl font-bold text-white">
          {t("number", { count: teamData.points })}
        </span>
      </div>

      <div className="flex flex-row gap-1.5" aria-label={t("Strikes")}>
        {[0, 1, 2].map((i) => (
          <div
            key={`strike-${team}-${i}`}
            className={`flex size-10 items-center justify-center rounded-lg border-2 ${
              i < teamData.mistakes
                ? "border-failure-900 bg-failure-500 text-white"
                : "border-dashed border-secondary-900 text-secondary-900"
            }`}
          >
            <X size={28} strokeWidth={4} />
          </div>
        ))}
      </div>

      <ControlButton
        id={`team${team}GivePointsButton`}
        variant="success"
        className="w-full"
        disabled={pointsGiven}
        icon={pointsGiven ? <Check size={20} /> : <Plus size={20} />}
        onClick={() => {
          updateGame((g) => {
            g.teams[team].points = g.teams[team].points + (g.point_tracker[g.round] ?? 0);
          });
          setPointsGiven(true);
        }}
      >
        {pointsGiven ? t("Points given") : t("Give {{count}} points", { count: roundPoints })}
      </ControlButton>
      <ControlButton
        id={`team${team}MistakeButton`}
        variant="danger"
        className="w-full"
        icon={<X size={20} strokeWidth={3} />}
        onClick={() => {
          const strikes = Math.min(3, teamData.mistakes + 1);
          updateGame((g) => {
            g.teams[team].mistakes = strikes;
          });
          send({ action: "mistake", data: strikes });
        }}
      >
        {t("Strike")}
      </ControlButton>
    </div>
  );
}

function MultiplierInput({ value, onCommit }: { value: number; onCommit: (value: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <input
      type="number"
      id="multiplierInput"
      min="1"
      className="w-14 rounded-lg border-2 border-secondary-700 bg-secondary-200 p-1 text-center text-lg font-bold text-foreground"
      value={draft ?? value}
      onChange={(e) => {
        setDraft(e.target.value);
        const parsed = parseInt(e.target.value);
        if (parsed >= 1) onCommit(parsed);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

export default function RoundStage(props: RoundStageProps) {
  const { game, updateGame, send } = props;
  const { t } = useTranslation();
  const round = game.rounds[game.round];
  const firstBuzz = getFirstBuzz(game);

  if (!round) {
    return (
      <p className="py-20 text-center text-2xl text-secondary-900">
        {t("This round does not exist in the loaded game. Pick another round above.")}
      </p>
    );
  }

  const roundPoints = game.point_tracker[game.round] ?? 0;

  function setMultiplier(value: number) {
    const safeValue = Number.isNaN(value) || value < 1 ? 1 : value;
    updateGame((g) => {
      g.rounds[g.round].multiply = safeValue;
    });
  }

  function toggleAnswer(index: number) {
    const answer = round.answers[index];
    if (!answer.trig) send({ action: "reveal" });
    updateGame((g) => {
      const r = g.rounds[g.round];
      const a = r.answers[index];
      a.trig = !a.trig;
      const delta = a.pnt * r.multiply;
      g.point_tracker[g.round] = Math.max(0, (g.point_tracker[g.round] ?? 0) + (a.trig ? delta : -delta));
    });
  }

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-[11rem_minmax(0,1fr)_11rem]">
      <div className="order-2 lg:order-1">
        <TeamPanel {...props} team={0} firstBuzz={firstBuzz} />
      </div>

      <div className="order-1 col-span-2 flex min-w-0 flex-col gap-3 lg:order-2 lg:col-span-1">
        {/* ROUND POINTS AND MULTIPLIER */}
        <div className="flex flex-row flex-wrap items-center justify-center gap-4">
          <div className="font-oswald flex flex-col items-center rounded-lg border-8 border-black bg-gradient-to-tr from-primary-900 to-primary-500 px-6 py-1">
            <span id="pointsText" className="text-xs font-semibold uppercase tracking-wider text-white opacity-80">
              {t("Points")}
            </span>
            <span id="pointsNumberText" className="text-4xl font-bold leading-tight text-white">
              {t("number", { count: roundPoints })}
            </span>
          </div>
          <div className="flex flex-row items-center gap-2 rounded-xl border-2 border-secondary-700 bg-secondary-300 p-1.5">
            <label id="multiplierText" htmlFor="multiplierInput" className="px-1 font-semibold text-foreground">
              {t("Points multiplier")}
            </label>
            <button
              type="button"
              aria-label={t("Decrease multiplier")}
              className="rounded-lg p-1 text-foreground hover:bg-secondary-500 disabled:opacity-30"
              disabled={round.multiply <= 1}
              onClick={() => setMultiplier(round.multiply - 1)}
            >
              <Minus size={18} />
            </button>
            <span className="text-lg font-bold text-foreground">x</span>
            <MultiplierInput value={round.multiply} onCommit={setMultiplier} />
            <button
              type="button"
              aria-label={t("Increase multiplier")}
              className="rounded-lg p-1 text-foreground hover:bg-secondary-500"
              onClick={() => setMultiplier(round.multiply + 1)}
            >
              <Plus size={18} />
            </button>
          </div>
        </div>

        {/* QUESTION */}
        <div className="flex flex-col items-center gap-2 rounded-xl bg-secondary-300 p-3 sm:flex-row sm:justify-between">
          <p id="currentRoundQuestionText" className="text-center text-2xl font-bold text-foreground sm:text-left">
            {round.question}
          </p>
          <HideGameQuestions game={game} setGame={props.setGame} send={send} />
        </div>

        {/* ANSWER BOARD */}
        <div className="font-oswald grid grid-flow-col grid-cols-1 gap-2 rounded-2xl bg-black p-3 sm:grid-cols-2 sm:grid-rows-4">
          {round.answers.map((answer, index) => (
            <button
              key={`answer-${index}`}
              id={`question${index}Button`}
              type="button"
              aria-pressed={answer.trig}
              title={answer.trig ? t("Click to hide this answer") : t("Click to reveal this answer")}
              onClick={() => toggleAnswer(index)}
              className={`group flex min-h-16 flex-row items-stretch overflow-hidden rounded-md border-4 text-left uppercase transition-all ${
                answer.trig
                  ? "border-white bg-gradient-to-t from-primary-900 via-primary-500 to-primary-700"
                  : "border-dashed border-primary-300 bg-primary-900 opacity-80 hover:border-solid hover:border-white hover:opacity-100"
              }`}
            >
              <span className="flex min-w-0 grow flex-col justify-center px-3 py-1">
                <span className="truncate text-xl font-bold text-white sm:text-2xl">{answer.ans}</span>
                <span className="flex flex-row items-center gap-1 text-xs font-semibold normal-case text-white opacity-80">
                  {answer.trig ? <Eye size={14} /> : <EyeOff size={14} />}
                  {answer.trig ? t("Showing on TV") : t("Hidden - click to reveal")}
                </span>
              </span>
              <span
                id={`answer${index}PointsText`}
                className="flex w-16 shrink-0 items-center justify-center border-l-2 border-primary-900 text-2xl font-bold text-white"
              >
                {t("number", { count: answer.pnt })}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-row flex-wrap items-center justify-center gap-2">
          <ControlButton
            id="showMistakeButton"
            variant="danger"
            icon={<X size={20} strokeWidth={3} />}
            title={t("Flash a big X on the TV without giving a strike")}
            onClick={() => send({ action: "show_mistake" })}
          >
            {t("Show X (no strike)")}
          </ControlButton>
          <ControlButton
            id="resetMistakesButton"
            icon={<RotateCcw size={18} />}
            onClick={() =>
              updateGame((g) => {
                g.teams.forEach((team) => {
                  team.mistakes = 0;
                });
              })
            }
          >
            {t("Reset Strikes")}
          </ControlButton>
        </div>
      </div>

      <div className="order-3">
        <TeamPanel {...props} team={1} firstBuzz={firstBuzz} />
      </div>
    </div>
  );
}
