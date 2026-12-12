import { FinalRound, Game } from "@/src/types/game";
import { Trophy } from "lucide-react";
import { useTranslation } from "react-i18next";

const WIN_POINTS = 200;
const calculateTotalPoints = (rounds: FinalRound[]) => rounds.reduce((total, round) => total + round.points, 0);

interface FinalRoundPointTotalsProps {
  game: Game;
}

export default function FinalRoundPointTotals({ game }: FinalRoundPointTotalsProps) {
  const { t } = useTranslation();
  const roundOneTotal = calculateTotalPoints(game.final_round ?? []);
  const roundTwoTotal = calculateTotalPoints(game.final_round_2 ?? []);
  const total = roundOneTotal + roundTwoTotal;
  const won = total >= WIN_POINTS;
  const activePlace = game.is_final_second ? 1 : 0;

  return (
    <div className="flex flex-row flex-wrap items-center justify-between gap-3 border-t-2 border-blue-700 pt-3">
      <div className="flex flex-row flex-wrap gap-2 font-sans">
        {[
          { title: "Round one", value: roundOneTotal },
          { title: "Round two", value: roundTwoTotal },
        ].map((item, place) => (
          <div
            key={item.title}
            className={`flex flex-row items-baseline gap-2 rounded-lg px-3 py-1 text-white ${
              place === activePlace ? "bg-blue-700" : "bg-blue-950"
            }`}
          >
            <span id={`finalRoundPointTotal${place}TitleText`} className="text-xs font-semibold uppercase">
              {t(item.title)}
            </span>
            <span id={`finalRoundPointTotal${place}TotalText`} className="text-xl font-bold">
              {t("number", { count: item.value })}
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-row items-center gap-3">
        <span className={`font-sans text-sm text-white ${won ? "font-bold" : "opacity-70"}`}>
          {won ? (
            <span className="flex flex-row items-center gap-1 text-warning-500">
              <Trophy size={16} />
              {t("win")}!
            </span>
          ) : (
            t("{{count}} more to win", { count: WIN_POINTS - total })
          )}
        </span>
        <div
          className={`flex h-12 items-center justify-center rounded-lg border-2 bg-black px-4 text-white ${
            won ? "border-warning-500" : ""
          }`}
        >
          <p id="finalRoundPointTotal2TitleText" className="text-2xl font-bold uppercase">
            {t("Total")}{" "}
            <span id="finalRoundPointTotal2TotalText" style={{ textShadow: "2px 2px 0 black" }}>
              {t("number", { count: total })}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
