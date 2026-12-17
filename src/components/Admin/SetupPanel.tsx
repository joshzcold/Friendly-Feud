import BuzzerSoundSettings from "@/components/Admin/AdminSettings/BuzzerSoundSettings";
import FinalRoundTitleChanger from "@/components/Admin/AdminSettings/FinalRoundTitleChanger";
import SettingsCheckbox from "@/components/Admin/AdminSettings/SettingsCheckbox";
import ControlButton from "@/components/Admin/ControlButton";
import CreateNewGameButton from "@/components/Admin/CreateNewGameButton";
import GameLoader from "@/components/Admin/GameLoader";
import HostBuzzerHelp from "@/components/Admin/HostBuzzerHelp";
import Panel from "@/components/Admin/Panel";
import ThemePicker from "@/components/Admin/ThemePicker";
import { TeamSettings, TitleSettings } from "@/components/Admin/TitlesAndLogoSettings";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { normalizeLanguage } from "@/i18n/languages";
import { Game, WSEvent } from "@/types/game";
import { BookOpen, Check, Image as ImageIcon, Palette, Tablet, Trophy, Users, Volume2 } from "lucide-react";
import { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";

interface SetupPanelProps {
  game: Game;
  setGame: Dispatch<SetStateAction<Game | null>>;
  send: (data: WSEvent) => void;
  room: string;
  hostPassword: string;
  gameSelector: string[];
  setCsvFileUpload: Dispatch<SetStateAction<File | null>>;
  setCsvFileUploadText: Dispatch<SetStateAction<string>>;
  imageUploaded: File | null;
  setImageUploaded: Dispatch<SetStateAction<File | null>>;
  onClose: () => void;
}

export default function SetupPanel({
  game,
  setGame,
  send,
  room,
  hostPassword,
  gameSelector,
  setCsvFileUpload,
  setCsvFileUploadText,
  imageUploaded,
  setImageUploaded,
  onClose,
}: SetupPanelProps) {
  const { i18n, t } = useTranslation();
  const gameLoaded = game.rounds != null;
  const sectionClass = "bg-background";

  return (
    <div id="settingsPanel" className="rounded-2xl border-2 border-primary-700 bg-secondary-200 p-4 shadow-md">
      <div className="mb-4 flex flex-row items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-foreground">{t("Game Setup")}</h2>
          <p className="text-sm text-foreground opacity-70">{t("Changes show up on the TV right away.")}</p>
        </div>
        <ControlButton id="closeSettingsButton" variant="primary" icon={<Check size={18} />} onClick={onClose}>
          {t("Done")}
        </ControlButton>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Panel title={t("Teams")} icon={<Users size={20} />} className={sectionClass}>
          <TeamSettings game={game} setGame={setGame} send={send} />
        </Panel>

        <Panel title={t("Title screen")} icon={<ImageIcon size={20} />} className={sectionClass}>
          <div className="flex flex-col gap-3">
            <TitleSettings
              game={game}
              send={send}
              room={room}
              setGame={setGame}
              setImageUploaded={setImageUploaded}
              imageUploaded={imageUploaded}
            />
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
          </div>
        </Panel>

        <Panel title={t("Questions")} icon={<BookOpen size={20} />} className={sectionClass}>
          <div className="flex flex-col items-start gap-3">
            {gameLoaded && (
              <div className="w-full">
                <GameLoader
                  gameSelector={gameSelector}
                  send={send}
                  setCsvFileUpload={setCsvFileUpload}
                  setCsvFileUploadText={setCsvFileUploadText}
                />
              </div>
            )}
            <CreateNewGameButton />
          </div>
        </Panel>

        <Panel title={t("Look and language")} icon={<Palette size={20} />} className={sectionClass}>
          <div className="flex flex-col gap-4">
            <ThemePicker game={game} setGame={setGame} send={send} />
            <LanguageSwitcher
              selectClassName="w-full min-w-0 rounded-xl border-2 border-secondary-700 bg-secondary-300 px-3 py-2 text-foreground"
              onChange={(e) => {
                const language = normalizeLanguage(e.target.value);
                i18n.changeLanguage(language);
                send({ action: "change_lang", data: language });
              }}
            />
          </div>
        </Panel>

        <Panel title={t("Sounds")} icon={<Volume2 size={20} />} className={sectionClass}>
          <BuzzerSoundSettings game={game} setGame={setGame} send={send} />
        </Panel>

        <Panel title={t("Final Round")} icon={<Trophy size={20} />} className={sectionClass}>
          <div className="flex flex-col gap-3">
            <FinalRoundTitleChanger game={game} setGame={setGame} send={send} />
            <SettingsCheckbox
              game={game}
              setGame={setGame}
              send={send}
              label="Team vs team"
              tooltip="Player 1 plays for the first team and player 2 for the second. Each player's points go to their own team instead of playing to 200 together."
              settingKey="final_round_teams"
              id="finalRoundTeamsInput"
            />
          </div>
        </Panel>

        <Panel title={t("Buzzer tablet")} icon={<Tablet size={20} />} className={sectionClass}>
          <HostBuzzerHelp room={room} hostPassword={hostPassword} passwordId="hostPassword" />
        </Panel>
      </div>
    </div>
  );
}
