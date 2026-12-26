import ControlButton from "@/components/Admin/ControlButton";
import { partyGames } from "@/lib/party/games";
import { PartyState, SendMove } from "@/types/party";
import { ChevronLeft, ChevronRight, House, Play, Trophy, Tv } from "lucide-react";
import { useTranslation } from "react-i18next";

const TITLE = -1;
const QUARRY_BOARD = 0;
const QUARRY_LAST_DIG = 1;
const LAST_DIG_PHASES = ["stake", "dig", "judge", "done"];

/** The host's round bar, matching the one on the Friendly Feud admin page. */
export default function RoundNav({ state, move }: { state: PartyState; move: SendMove }) {
  const { t } = useTranslation();
  const goTo = (round: number) => {
    const guesses = state.game === "price" && state.view.phase === "guess" ? state.view.locked.length : 0;
    if (guesses && !window.confirm(t("Leave this item without revealing it? The guesses will be lost."))) return;
    move("goto", { round });
  };
  const onTitle = state.view.phase === "ready";
  const price = state.game === "price";

  const quarry = state.game === "quarry";
  const onLastDig = quarry && LAST_DIG_PHASES.includes(state.view.phase);
  const total = quarry ? 0 : state.view.total;
  const round = quarry ? 0 : state.view.number - 1;
  const isLast = round >= total - 1;

  let screen: string;
  if (onTitle) screen = t("Title Screen");
  else if (state.view.phase === "done") screen = t("Final scores");
  else if (price) screen = t("Item {{number}} of {{total}}", { number: round + 1, total });
  else if (quarry) {
    screen = onLastDig ? t("The Last Dig") : t(partyGames.find((game) => game.id === state.game)?.title ?? "");
  } else {
    screen = t("Round {{current}} of {{total}}", {
      current: t("number", { count: round + 1 }),
      total: t("number", { count: total }),
    });
  }

  return (
    <nav className="flex flex-col gap-2 rounded-2xl border-2 border-secondary-500 bg-secondary-200 px-3 py-2 shadow-sm lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-row items-center gap-3">
        <span className="relative flex size-3">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-failure-500 opacity-75 motion-reduce:animate-none" />
          <span className="relative inline-flex size-3 rounded-full bg-failure-500" />
        </span>
        <Tv className="text-foreground" size={22} />
        <p id="partyScreen" className="text-lg text-foreground">
          <span className="opacity-70">{t("On the TV")}:</span> <span className="font-bold">{screen}</span>
        </p>
      </div>
      <div className="flex flex-row flex-wrap items-center gap-2">
        <ControlButton id="partyTitle" active={onTitle} icon={<House size={18} />} onClick={() => goTo(TITLE)}>
          {t("Title Screen")}
        </ControlButton>
        {quarry ? (
          <>
            <ControlButton
              id="quarryBoard"
              variant={onTitle ? "success" : "neutral"}
              active={!onTitle && !onLastDig}
              icon={<Play size={18} />}
              onClick={() => goTo(QUARRY_BOARD)}
            >
              {onTitle ? t("Go to the quarry") : t("Back to the quarry")}
            </ControlButton>
            <ControlButton
              id="quarryLast"
              variant="warning"
              active={onLastDig}
              icon={<Trophy size={18} />}
              onClick={() => goTo(QUARRY_LAST_DIG)}
            >
              {t("The Last Dig")}
            </ControlButton>
          </>
        ) : (
          <>
            {onTitle && (
              <ControlButton id="partyStart" variant="success" icon={<Play size={18} />} onClick={() => goTo(0)}>
                {price ? t("Start the game") : t("Start Round 1")}
              </ControlButton>
            )}
            <div className="flex flex-row items-center gap-1 rounded-xl border-2 border-secondary-700 bg-secondary-300 px-1 py-0.5">
              {!onTitle && (
                <button
                  id="partyPrevious"
                  type="button"
                  title={price ? t("Previous item") : t("Previous Round")}
                  aria-label={price ? t("Previous item") : t("Previous Round")}
                  disabled={round <= 0}
                  className="rounded-lg p-1.5 text-foreground hover:bg-secondary-500 disabled:opacity-30"
                  onClick={() => goTo(round - 1)}
                >
                  <ChevronLeft size={20} />
                </button>
              )}
              <select
                id="partyRound"
                aria-label={price ? t("Jump to item") : t("Jump to round")}
                className="rounded-lg bg-secondary-300 px-2 py-1.5 font-semibold text-foreground"
                value={round}
                onChange={(e) => goTo(Number(e.target.value))}
              >
                {onTitle && (
                  <option value={TITLE} disabled>
                    {price ? t("Jump to item") : t("Jump to round")}
                  </option>
                )}
                {Array.from({ length: total }, (_, i) => (
                  <option key={i} value={i}>
                    {price ? t("item") : t("round")} {t("number", { count: i + 1 })}
                  </option>
                ))}
              </select>
            </div>
            {!onTitle && (
              <ControlButton id="partyNext" disabled={isLast} onClick={() => goTo(round + 1)}>
                {price ? t("Skip to the next item") : t("Next Round")}
                <ChevronRight size={20} />
              </ControlButton>
            )}
          </>
        )}
      </div>
    </nav>
  );
}
