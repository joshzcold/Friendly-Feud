import TitleLogoUpload from "@/components/Admin/TitleLogoUpload";
import { debounce } from "@/lib/utils";
import { Game, WSEvent } from "@/types/game";
import { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";

const inputClass =
  "min-w-0 rounded-xl border-2 border-secondary-700 bg-secondary-300 px-3 py-2 text-lg text-foreground placeholder:text-secondary-900";

interface TitleSettingsProps {
  game: Game;
  send: (data: WSEvent) => void;
  room: string;
  setGame: Dispatch<SetStateAction<Game | null>>;
  setImageUploaded: Dispatch<SetStateAction<File | null>>;
  imageUploaded: File | null;
}

export function TitleSettings({ game, send, room, setGame, setImageUploaded, imageUploaded }: TitleSettingsProps) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="font-semibold text-foreground">{t("Title Text")}</span>
        <input
          id="titleTextInput"
          className={inputClass}
          onChange={debounce((e: React.ChangeEvent<HTMLInputElement>) => {
            const newTitleText = e.target.value;
            setGame((prevGame) => {
              if (prevGame === null) {
                return prevGame;
              }
              const updatedGame = { ...prevGame, title_text: newTitleText };
              send({ action: "data", data: updatedGame });
              return updatedGame;
            });
          })}
          placeholder={t("My Family")}
          defaultValue={game.title_text}
        />
      </label>
      <TitleLogoUpload
        send={send}
        room={room}
        setGame={setGame}
        game={game}
        setImageUploaded={setImageUploaded}
        imageUploaded={imageUploaded}
      />
    </div>
  );
}

interface TeamSettingsProps {
  game: Game;
  send: (data: WSEvent) => void;
  setGame: Dispatch<SetStateAction<Game | null>>;
}

const TEAM_INPUT_IDS = [
  { name: "teamOneNameInput", points: "teamOnePointsInput" },
  { name: "teamTwoNameInput", points: "teamTwoPointsInput" },
];

export function TeamSettings({ game, send, setGame }: TeamSettingsProps) {
  const { t } = useTranslation();

  function updateTeam(team: number, change: { name?: string; points?: number }) {
    setGame((prevGame) => {
      if (prevGame === null) {
        return prevGame;
      }
      const teams = prevGame.teams.map((current, index) => (index === team ? { ...current, ...change } : current));
      const updatedGame = { ...prevGame, teams };
      send({ action: "data", data: updatedGame });
      return updatedGame;
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-2 text-sm font-semibold text-foreground opacity-80">
        <span>{t("Team Name")}</span>
        <span>{t("Score")}</span>
      </div>
      {TEAM_INPUT_IDS.map((ids, team) => (
        <div key={ids.name} className="grid grid-cols-[minmax(0,1fr)_5rem] gap-2">
          <input
            id={ids.name}
            aria-label={`${t("Team Name")} ${team + 1}`}
            className={inputClass}
            onChange={debounce((e: React.ChangeEvent<HTMLInputElement>) => updateTeam(team, { name: e.target.value }))}
            placeholder={t("Team Name")}
            defaultValue={game.teams[team].name}
          />
          <input
            id={ids.points}
            aria-label={`${t("Score")} ${team + 1}`}
            type="number"
            min="0"
            required
            className={`${inputClass} text-center`}
            onChange={(e) => {
              const points = parseInt(e.target.value);
              updateTeam(team, { points: Number.isNaN(points) ? 0 : points });
            }}
            value={game.teams[team].points}
          />
        </div>
      ))}
    </div>
  );
}
