import ControlButton from "@/components/Admin/ControlButton";
import Panel from "@/components/Admin/Panel";
import { ERROR_CODES } from "@/i18n/errorCodes";
import { MAX_MUSIC_MB, readTrack } from "@/lib/party/music";
import { MAX_PICTURE_MB, PICTURE_TYPES, readPicture } from "@/lib/party/pictures";
import { neutralButtonClass } from "@/lib/party/styles";
import { PartyState } from "@/types/party";
import { ImageUp, Music, Pause, Play, Trash2, Tv, Volume2 } from "lucide-react";
import { ChangeEvent, ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { cardsOf } from "./fx/Mascot";
import { mediaUrl } from "./RoomLogo";

const VOLUME_DELAY_MS = 120;

interface UploadProps {
  id: string;
  icon: ReactNode;
  label: string;
  accept: string;
  limit: number;
  read: (file: File) => Promise<string>;
  onRead: (url: string) => void;
}

function Upload({ id, icon, label, accept, limit, read, onRead }: UploadProps) {
  const { t } = useTranslation();
  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      onRead(await read(file));
    } catch (problem) {
      const code = problem instanceof Error ? problem.message : ERROR_CODES.UNKNOWN_FILE_TYPE;
      toast.error(t(code, { message: `${limit}MB` }));
    }
    input.value = "";
  };
  return (
    <label className={`${neutralButtonClass} focus-within:ring-4 focus-within:ring-primary-300`}>
      {icon}
      {label}
      <input id={id} className="sr-only" type="file" accept={accept} onChange={upload} />
    </label>
  );
}

interface WindowPanelProps {
  state: PartyState;
  send: (message: Record<string, unknown> & { action: string }) => void;
}

/** What the host can change about the game window in every game. */
export default function WindowPanel({ state, send }: WindowPanelProps) {
  const { t } = useTranslation();
  const { track, playing } = state.music;
  const [volume, setVolume] = useState(state.music.volume);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const changeVolume = (next: number) => {
    setVolume(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => send({ action: "set_music", payload: { volume: next } }), VOLUME_DELAY_MS);
  };

  const hiders = [
    { id: "hideCode", label: "Hide the room code", action: "hide_code", hidden: state.codeHidden },
    ...(cardsOf(state)
      ? [
          { id: "hideMascot", label: "Hide the mascot", action: "hide_mascot", hidden: state.mascotHidden },
          {
            id: "hideCharacters",
            label: "Hide the player characters",
            action: "hide_characters",
            hidden: state.charactersHidden,
          },
        ]
      : []),
  ];

  return (
    <Panel id="windowPanel" icon={<Tv size={20} />} title={t("Game window")}>
      <div className="flex flex-col gap-4 text-foreground">
        <div className="flex flex-col gap-2">
          {hiders.map(({ id, label, action, hidden }) => (
            <label key={id} className="flex cursor-pointer flex-row items-center gap-3">
              <input
                id={id}
                type="checkbox"
                className="size-5 shrink-0 cursor-pointer rounded accent-primary-700"
                checked={hidden}
                onChange={(e) => send({ action, hidden: e.target.checked })}
              />
              {t(label)}
            </label>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">{t("Music")}</h3>
          <div className="flex items-center gap-3">
            <ControlButton
              id="musicToggle"
              size="sm"
              className="shrink-0"
              variant={playing ? "success" : "neutral"}
              icon={playing ? <Pause size={16} /> : <Play size={16} />}
              onClick={() => send({ action: "set_music", payload: { playing: !playing } })}
            >
              <span className="first-letter:uppercase">{t(playing ? "Pause" : "Play")}</span>
            </ControlButton>
            <Volume2 size={18} className="shrink-0" aria-hidden="true" />
            <input
              id="musicVolume"
              type="range"
              min={0}
              max={100}
              step={5}
              aria-label={t("Music volume")}
              className="min-w-0 grow cursor-pointer accent-primary-700"
              value={volume}
              onChange={(e) => changeVolume(Number(e.target.value))}
            />
          </div>
          {track ? (
            <ControlButton
              id="musicRemove"
              size="sm"
              icon={<Trash2 size={16} />}
              onClick={() => send({ action: "upload_music", payload: "" })}
            >
              {t("Back to the built-in music")}
            </ControlButton>
          ) : (
            <Upload
              id="musicFile"
              icon={<Music size={18} />}
              label={t("Upload Music")}
              accept=".mp3,audio/mpeg"
              limit={MAX_MUSIC_MB}
              read={readTrack}
              onRead={(payload) => send({ action: "upload_music", payload })}
            />
          )}
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">{t("Logo")}</h3>
          {state.logo ? (
            <>
              <img
                id="logoPreview"
                src={mediaUrl(state.room, state.logo)}
                alt={t("Logo")}
                className="h-24 w-full rounded-lg border-2 border-secondary-500 object-contain p-1"
              />
              <ControlButton
                id="logoRemove"
                size="sm"
                icon={<Trash2 size={16} />}
                onClick={() => send({ action: "upload_logo", payload: "" })}
              >
                {t("Back to the game's logo")}
              </ControlButton>
            </>
          ) : (
            <Upload
              id="logoFile"
              icon={<ImageUp size={18} />}
              label={t("Upload logo")}
              accept={PICTURE_TYPES}
              limit={MAX_PICTURE_MB}
              read={readPicture}
              onRead={(payload) => send({ action: "upload_logo", payload })}
            />
          )}
        </div>
      </div>
    </Panel>
  );
}
