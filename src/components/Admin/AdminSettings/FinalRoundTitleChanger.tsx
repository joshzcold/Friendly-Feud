import { debounce } from "@/lib/utils";
import { Game, WSEvent } from "@/types/game";
import { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";

interface FinalRoundTitleChangerProps {
  game: Game;
  setGame: Dispatch<SetStateAction<Game | null>>;
  send: (data: WSEvent) => void;
}

export default function FinalRoundTitleChanger({ game, setGame, send }: FinalRoundTitleChangerProps) {
  const { t } = useTranslation();

  const finalRoundTitle = game.settings.final_round_title ?? t("Final Round");

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setGame((prevGame) => {
      const finalRoundTitle = e.target.value;

      if (prevGame === null) {
        return prevGame;
      }

      const updatedGame = {
        ...prevGame,
        settings: {
          ...prevGame.settings,
          final_round_title: finalRoundTitle,
        },
      };

      send({ action: "data", data: updatedGame });

      return updatedGame;
    });
  };

  return (
    <label className="flex flex-col gap-1">
      <span className="font-semibold text-foreground">{t("Final Round Title")}</span>
      <input
        id="finalRoundTitleChangerInput"
        className="min-w-0 rounded-xl border-2 border-secondary-700 bg-secondary-300 px-3 py-2 text-lg text-foreground placeholder:text-secondary-900"
        onChange={debounce(handleChange)}
        defaultValue={finalRoundTitle}
      />
    </label>
  );
}
