import ControlButton from "@/components/Admin/ControlButton";
import FinalRoundButtonControls from "@/components/Admin/GameDisplay/FinalRoundButtonControls";
import MultiplierControl from "@/components/Admin/MultiplierControl";
import { AdminControls } from "@/components/Admin/types";
import { anyFinalRoundPointsGiven, getFinalRoundMultiplier } from "@/lib/utils";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Pause, Play, RotateCcw, Timer } from "lucide-react";
import { useTranslation } from "react-i18next";

interface FinalRoundStageProps extends AdminControls {
  timerStarted: boolean;
  timerCompleted: boolean;
  timerValue: number;
  setTimerStarted: (started: boolean) => void;
  setTimerCompleted: (completed: boolean) => void;
}

export default function FinalRoundStage({
  game,
  setGame,
  send,
  updateGame,
  timerStarted,
  timerCompleted,
  timerValue,
  setTimerStarted,
  setTimerCompleted,
}: FinalRoundStageProps) {
  const { t } = useTranslation();
  const finalTitle = game.settings.final_round_title || t("Final Round");
  const timerIndex = game.is_final_second ? 1 : 0;
  const activeTimer = game.final_round_timers[timerIndex];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 rounded-2xl bg-secondary-300 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-2">
          <div className="flex flex-row flex-wrap items-center gap-3">
            <h2 id="finalRoundNumberText" className="text-3xl font-bold text-foreground">
              {finalTitle} {t("number", { count: game.is_final_second ? 2 : 1 })}
            </h2>
            {game.settings.final_round_teams && (
              <MultiplierControl
                inputId="finalRoundMultiplierInput"
                value={getFinalRoundMultiplier(game)}
                // Changing it after points were given would make the totals differ from the team scores.
                disabled={anyFinalRoundPointsGiven(game)}
                onChange={(value) =>
                  updateGame((g) => {
                    g.final_round_multiply = value;
                  })
                }
              />
            )}
          </div>
          <div className="flex flex-row flex-wrap gap-2">
            {!game.is_final_second ? (
              <ControlButton
                id="startFinalRound2Button"
                variant="primary"
                disabled={timerStarted}
                onClick={() => {
                  updateGame((g) => {
                    g.is_final_second = true;
                    g.hide_first_round = true;
                  });
                  send({ action: "set_timer", data: game.final_round_timers[1] });
                  setTimerCompleted(false);
                }}
              >
                {t("start")} {finalTitle} {t("number", { count: 2 })}
                <ArrowRight size={18} />
              </ControlButton>
            ) : (
              <>
                <ControlButton
                  id="backToRound1FinalButton"
                  icon={<ArrowLeft size={18} />}
                  disabled={timerStarted}
                  onClick={() => {
                    updateGame((g) => {
                      g.is_final_round = true;
                      g.hide_first_round = false;
                      g.is_final_second = false;
                    });
                    send({ action: "set_timer", data: game.final_round_timers[0] });
                  }}
                >
                  {t("Back To")} {finalTitle} {t("number", { count: 1 })}
                </ControlButton>
                {game.hide_first_round ? (
                  <ControlButton
                    id="revealFirstRoundFinalButton"
                    variant="primary"
                    icon={<Eye size={18} />}
                    onClick={() =>
                      updateGame((g) => {
                        g.hide_first_round = false;
                      })
                    }
                  >
                    {t("Reveal First Round Answers")}
                  </ControlButton>
                ) : (
                  <ControlButton
                    id="hideFirstRoundAnswersButton"
                    icon={<EyeOff size={18} />}
                    onClick={() =>
                      updateGame((g) => {
                        g.hide_first_round = true;
                      })
                    }
                  >
                    {t("Hide First Round Answers")}
                  </ControlButton>
                )}
              </>
            )}
          </div>
        </div>

        {/* TIMER */}
        <div className="flex flex-row items-center gap-3">
          <div
            className={`flex size-20 shrink-0 flex-col items-center justify-center rounded-full border-4 text-white ${
              timerStarted ? "border-warning-500 bg-primary-900" : "border-black bg-primary-700"
            }`}
            aria-live="polite"
          >
            <Timer size={14} className="opacity-80" />
            <span id="adminTimerValue" className="text-3xl font-bold leading-none">
              {t("number", { count: timerValue })}
            </span>
          </div>
          <div className="flex flex-col gap-2">
            {!timerStarted ? (
              <ControlButton
                id="startTimerButton"
                variant="success"
                icon={<Play size={18} />}
                disabled={timerCompleted}
                onClick={() => {
                  send({ action: "start_timer", data: activeTimer });
                  setTimerStarted(true);
                  setTimerCompleted(false);
                }}
              >
                {t("Start Timer")}
              </ControlButton>
            ) : (
              <ControlButton
                id="stopTimerButton"
                variant="danger"
                icon={<Pause size={18} />}
                onClick={() => {
                  send({ action: "stop_timer" });
                  setTimerStarted(false);
                }}
              >
                {t("Stop Timer")}
              </ControlButton>
            )}
            <ControlButton
              id="resetTimerButton"
              size="sm"
              icon={<RotateCcw size={16} />}
              disabled={timerStarted}
              onClick={() => {
                send({ action: "set_timer", data: activeTimer });
                setTimerCompleted(false);
              }}
            >
              {t("Reset Timer")}
            </ControlButton>
          </div>
        </div>
      </div>

      <p className="text-sm text-foreground opacity-70">
        {t("For each answer: type what the player said, reveal it, pick the matching answer, then award points.")}
      </p>
      <FinalRoundButtonControls game={game} setGame={setGame} send={send} />
    </div>
  );
}
