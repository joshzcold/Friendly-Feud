import { THEMES } from "@/lib/themes";
import { Game, GameTheme, WSEvent } from "@/src/types/game";
import { Palette } from "lucide-react";
import { useTheme } from "next-themes";
import { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";

interface ThemeSwitcherProps {
  game: Game | GameTheme;
  setGame: Dispatch<SetStateAction<Game | null>> | Dispatch<SetStateAction<GameTheme>>;
  send: (data: WSEvent) => void;
}

export default function ThemeSwitcher({ game, setGame, send }: ThemeSwitcherProps) {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();

  const handleThemeChange = (newTheme: string) => {
    try {
      setTheme(newTheme);

      // Create deep copy of game state
      const updatedGame = JSON.parse(JSON.stringify(game));
      updatedGame.settings.theme = newTheme;

      // Update local state
      setGame(updatedGame);

      // Send update to server
      send({
        action: "data",
        data: updatedGame,
      });
    } catch (error) {
      console.error("Error updating theme:", error);
      // Revert theme on error
      setTheme(game.settings.theme);
    }
  };

  return (
    <div className="flex flex-row items-center space-x-5">
      <Palette color="gray" />
      <select
        id="themeSwitcherInput"
        className="w-full rounded-lg bg-secondary-300 p-2 capitalize text-foreground sm:w-fit"
        value={theme || "default"}
        onChange={(e) => handleThemeChange(e.target.value)}
        aria-label={t("Select theme")}
      >
        {THEMES.map((option) => (
          <option
            value={option.key}
            key={`theme-${option.key}`}
            style={{ backgroundColor: option.swatch.background }}
            className={`${option.mode === "dark" ? "text-white" : "text-black"} capitalize`}
          >
            {t(option.title)}
          </option>
        ))}
      </select>
    </div>
  );
}
