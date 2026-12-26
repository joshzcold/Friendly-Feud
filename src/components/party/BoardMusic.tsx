import { BUILT_IN_TRACK } from "@/lib/party/music";
import { PartyState } from "@/types/party";
import { Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { mediaUrl } from "./RoomLogo";

/** Plays the host's music in the game window. */
export default function BoardMusic({ state }: { state: PartyState }) {
  const { t } = useTranslation();
  const audio = useRef<HTMLAudioElement>(null);
  const [blocked, setBlocked] = useState(false);
  const { track, playing, volume } = state.music;
  const src = track ? mediaUrl(state.room, track) : BUILT_IN_TRACK;

  useEffect(() => {
    if (audio.current) audio.current.volume = volume / 100;
  }, [volume]);

  useEffect(() => {
    const player = audio.current;
    if (!player || !playing) return;
    const start = () => {
      player.play().then(
        () => setBlocked(false),
        (error) => setBlocked(error instanceof Error && error.name === "NotAllowedError")
      );
    };
    start();
    // Browsers keep a window silent until somebody has clicked or typed in it.
    window.addEventListener("pointerup", start);
    window.addEventListener("keyup", start);
    return () => {
      window.removeEventListener("pointerup", start);
      window.removeEventListener("keyup", start);
      player.pause();
    };
  }, [src, playing]);

  return (
    <>
      <audio ref={audio} id="boardMusic" src={src} loop preload="none" />
      {playing && blocked && (
        <button
          id="boardUnmute"
          className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-xl bg-secondary-500 px-6 py-3 text-2xl font-bold text-foreground shadow-lg"
        >
          <Volume2 size={28} />
          {t("Click anywhere to turn on the sound")}
        </button>
      )}
    </>
  );
}
