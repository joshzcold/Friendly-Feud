import ControlButton from "@/components/Admin/ControlButton";
import { AdminControls } from "@/components/Admin/types";
import { ChevronLeft, ChevronRight, House, Play, Trophy, Tv } from "lucide-react";
import { useTranslation } from "react-i18next";

interface ScreenNavProps extends AdminControls {
  resetPointsGiven: () => void;
}

export default function ScreenNav({ game, updateGame, send, resetPointsGiven }: ScreenNavProps) {
  const { t } = useTranslation();
  const totalRounds = game.rounds.length;
  const onTitle = game.title;
  const onFinal = !onTitle && game.is_final_round;
  const onRound = !onTitle && !onFinal;
  const isLastRound = game.round >= totalRounds - 1;

  let currentScreen: string;
  if (onTitle) {
    currentScreen = t("Title Screen");
  } else if (onFinal) {
    currentScreen = `${game.settings.final_round_title || t("Final Round")} ${t("number", {
      count: game.is_final_second ? 2 : 1,
    })}`;
  } else {
    currentScreen = t("Round {{current}} of {{total}}", {
      current: t("number", { count: game.round + 1 }),
      total: t("number", { count: totalRounds }),
    });
  }

  function goToRound(index: number) {
    updateGame((g) => {
      g.round = index;
      g.title = false;
      g.is_final_round = false;
      g.is_final_second = false;
      g.teams[0].mistakes = 0;
      g.teams[1].mistakes = 0;
    });
    resetPointsGiven();
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border-2 border-secondary-500 bg-secondary-200 p-3 shadow-sm xl:flex-row xl:items-center xl:justify-between">
      <div className="flex flex-row items-center gap-3">
        <span className="relative flex size-3">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-failure-500 opacity-75" />
          <span className="relative inline-flex size-3 rounded-full bg-failure-500" />
        </span>
        <Tv className="text-foreground" size={22} />
        <p id="currentScreenText" className="text-xl text-foreground">
          <span className="opacity-70">{t("On the TV")}:</span> <span className="font-bold">{currentScreen}</span>
        </p>
      </div>

      <div className="flex flex-row flex-wrap items-center gap-2">
        <ControlButton
          id="titleCardButton"
          active={onTitle}
          icon={<House size={18} />}
          onClick={() =>
            updateGame((g) => {
              g.title = true;
              g.round = 0;
              g.is_final_round = false;
              g.is_final_second = false;
            })
          }
        >
          {t("Title Screen")}
        </ControlButton>

        <ControlButton
          id="startRoundOneButton"
          variant={onTitle ? "success" : "neutral"}
          size={onTitle ? "lg" : "md"}
          icon={<Play size={onTitle ? 22 : 18} />}
          onClick={() => {
            updateGame((g) => {
              g.title = false;
              g.is_final_round = false;
              g.is_final_second = false;
              g.round = 0;
            });
            resetPointsGiven();
          }}
        >
          {t("Start Round 1")}
        </ControlButton>

        <div className="flex flex-row items-center gap-1 rounded-xl border-2 border-secondary-700 bg-secondary-300 p-1">
          <button
            id="previousRoundButton"
            type="button"
            title={t("Previous Round")}
            aria-label={t("Previous Round")}
            disabled={!onRound || game.round === 0}
            className="rounded-lg p-1.5 text-foreground hover:bg-secondary-500 disabled:opacity-30"
            onClick={() => goToRound(game.round - 1)}
          >
            <ChevronLeft size={20} />
          </button>
          <select
            id="roundSelector"
            aria-label={t("Jump to round")}
            className="rounded-lg bg-secondary-300 px-2 py-1.5 font-semibold text-foreground"
            value={game.round}
            onChange={(e) => goToRound(parseInt(e.target.value))}
          >
            {game.rounds.map((_, index) => (
              <option value={index} key={`round-select-${index}`}>
                {t("round")} {t("number", { count: index + 1 })}
              </option>
            ))}
          </select>
        </div>

        {!onTitle && (
          <ControlButton
            id="nextRoundButton"
            variant={onRound && !isLastRound ? "primary" : "neutral"}
            size={onRound && !isLastRound ? "lg" : "md"}
            disabled={onRound && isLastRound}
            onClick={() => goToRound(Math.min(game.round + 1, totalRounds - 1))}
          >
            {t("Next Round")}
            <ChevronRight size={22} />
          </ControlButton>
        )}

        {game.final_round && (
          <ControlButton
            id="finalRoundButton"
            variant={onRound && isLastRound ? "warning" : "neutral"}
            size={onRound && isLastRound ? "lg" : "md"}
            active={onFinal}
            icon={<Trophy size={18} />}
            onClick={() => {
              updateGame((g) => {
                g.title = false;
                g.is_final_round = true;
                g.is_final_second = false;
              });
              send({ action: "set_timer", data: game.final_round_timers[0] });
            }}
          >
            {game.settings.final_round_title || t("Final Round")}
          </ControlButton>
        )}
      </div>
    </div>
  );
}
