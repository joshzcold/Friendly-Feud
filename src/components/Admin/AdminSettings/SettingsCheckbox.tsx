import ToolTipIcon from "@/components/ui/tooltip";
import { Game, Settings, WSAction, WSEvent } from "@/src/types/game";
import { Dispatch, SetStateAction, useId } from "react";
import { useTranslation } from "react-i18next";

interface SettingsCheckboxProps {
  game: Game;
  setGame: Dispatch<SetStateAction<Game | null>>;
  send: (data: WSEvent) => void;
  label: string;
  tooltip: string;
  settingKey: { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
  disabled?: boolean;
  /** Optional stable id, e.g. for tests. */
  id?: string;
}

export default function SettingsCheckbox({
  game,
  setGame,
  send,
  label,
  tooltip,
  settingKey,
  disabled,
  id: idProp,
}: SettingsCheckboxProps) {
  const { t } = useTranslation();
  const generatedId = useId();
  const id = idProp ?? generatedId;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const checked = e.target.checked;
    const updatedGame = {
      ...game,
      settings: { ...game.settings, [settingKey]: checked },
    };
    send({ action: WSAction.DATA, data: updatedGame });
    setGame(updatedGame);
  };

  return (
    <div className={`flex flex-row items-center gap-3 ${disabled ? "opacity-50" : ""}`}>
      <input
        id={id}
        className="size-5 shrink-0 cursor-pointer rounded accent-primary-700"
        checked={game.settings[settingKey] as boolean}
        disabled={disabled}
        onChange={handleChange}
        type="checkbox"
      />
      <label htmlFor={id} className="cursor-pointer text-foreground">
        {t(label)}
      </label>
      <ToolTipIcon message={t(tooltip)} />
    </div>
  );
}
