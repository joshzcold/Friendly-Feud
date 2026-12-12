import { THEMES } from "@/lib/themes";
import { Game, WSEvent } from "@/types/game";
import { Check } from "lucide-react";
import { useTheme } from "next-themes";
import { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";

interface ThemePickerProps {
  game: Game;
  setGame: Dispatch<SetStateAction<Game | null>>;
  send: (data: WSEvent) => void;
}

export default function ThemePicker({ game, setGame, send }: ThemePickerProps) {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();
  const activeTheme = theme || game.settings.theme || "default";

  function chooseTheme(newTheme: string) {
    setTheme(newTheme);
    const updatedGame = { ...game, settings: { ...game.settings, theme: newTheme } };
    setGame(updatedGame);
    send({ action: "data", data: updatedGame });
  }

  return (
    <div
      id="themeSwitcherInput"
      role="radiogroup"
      aria-label={t("Select theme")}
      className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-2 xl:grid-cols-3"
    >
      {THEMES.map((option) => {
        const selected = option.key === activeTheme;
        return (
          <button
            key={option.key}
            id={`themeOption-${option.key}`}
            type="button"
            role="radio"
            title={option.description ? t(option.description) : undefined}
            aria-checked={selected}
            onClick={() => chooseTheme(option.key)}
            className={`relative flex flex-col overflow-hidden rounded-xl border-2 text-left transition-shadow ${
              selected ? "border-primary-700 ring-4 ring-primary-300" : "border-secondary-700 hover:shadow-md"
            }`}
          >
            <span
              className="flex h-12 items-center justify-center p-2"
              style={{ backgroundColor: option.swatch.background }}
            >
              <span
                className="h-full w-full rounded-md border-2 border-black"
                style={{ backgroundImage: `linear-gradient(to top right, ${option.swatch.from}, ${option.swatch.to})` }}
              />
            </span>
            <span className="flex flex-row items-center justify-between gap-1 bg-secondary-300 px-2 py-1 text-xs font-semibold capitalize text-foreground">
              {t(option.title)}
              {selected && <Check size={14} />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
