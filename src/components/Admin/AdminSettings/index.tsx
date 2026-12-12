import { Game, WSEvent } from "@/src/types/game";
import { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import ToolTipIcon from "../../ui/tooltip";
import BuzzerSoundSettings from "./BuzzerSoundSettings";
import FinalRoundTitleChanger from "./FinalRoundTitleChanger";
import SettingsCheckbox from "./SettingsCheckbox";

interface AdminSettingsProps {
  game: Game;
  setGame: Dispatch<SetStateAction<Game | null>>;
  send: (data: WSEvent) => void;
  hostPassword: string;
}

export default function AdminSettings({ game, setGame, send, hostPassword }: AdminSettingsProps) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center">
      <div className="grid grid-cols-2 gap-x-48 gap-y-10">
        <FinalRoundTitleChanger game={game} setGame={setGame} send={send} />
        <BuzzerSoundSettings game={game} setGame={setGame} send={send} />
        <SettingsCheckbox
          game={game}
          setGame={setGame}
          send={send}
          label="Hide Join Info"
          tooltip="Hide the room code and team info on the title screen"
          settingKey="hide_join_info"
        />
        <SettingsCheckbox
          game={game}
          setGame={setGame}
          send={send}
          label="Player Avatars"
          tooltip="Let players pick an avatar that is shown in the game"
          settingKey="avatars_enabled"
        />
        <div className="flex flex-row items-center space-x-2">
          <ToolTipIcon message={t("Used when setting up buzzers on an external admin device.")} />
          <p className="text-xl capitalize text-foreground">{t("host password")}:</p>
          <p id="hostPassword" className="rounded-sm bg-secondary-500 p-2 text-xl text-foreground">
            {hostPassword}
          </p>
        </div>
      </div>
    </div>
  );
}
