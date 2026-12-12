import { Game, WSEvent } from "@/src/types/game";
import { Eye, EyeOff } from "lucide-react";
import { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";

interface HideGameQuestionsProps {
  game: Game;
  setGame: Dispatch<SetStateAction<Game | null>>;
  send: (data: WSEvent) => void;
}

export default function HideGameQuestions({ game, setGame, send }: HideGameQuestionsProps) {
  const { t } = useTranslation();
  const hidden = game.settings.hide_questions;

  return (
    <button
      id="hideQuestionsInput"
      type="button"
      aria-pressed={!hidden}
      title={hidden ? t("The question is hidden on the TV") : t("The question is showing on the TV")}
      className={`inline-flex shrink-0 items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-semibold ${
        hidden
          ? "border-secondary-700 bg-secondary-200 text-foreground hover:bg-secondary-500"
          : "border-success-900 bg-success-200 text-foreground hover:bg-success-300"
      }`}
      onClick={() => {
        setGame((prevGame) => {
          if (prevGame === null) {
            return prevGame;
          }

          const updatedGame = {
            ...prevGame,
            settings: {
              ...prevGame.settings,
              hide_questions: !prevGame.settings.hide_questions,
            },
          };

          send({ action: "data", data: updatedGame });

          return updatedGame;
        });
      }}
    >
      {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
      {hidden ? t("Show questions") : t("Hide questions")}
    </button>
  );
}
