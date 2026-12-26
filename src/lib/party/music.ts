import { ERROR_CODES } from "@/i18n/errorCodes";

export const BUILT_IN_TRACK = "/title.mp3";

/** The server's own limit is maxMusicBytes in backend/party/media.go. */
export const MAX_MUSIC_MB = Math.min(Number(process.env.NEXT_PUBLIC_MAX_AUDIO_UPLOAD_SIZE_MB) || 8, 8);

export const MUSIC_TOO_LARGE = "Audio too large, the limit is {{message}}";
export const NOT_MUSIC = "That file is not an MP3";

/** Turns an MP3 file into a data URL. Throws a message to translate when the file breaks the rules. */
export async function readTrack(file: File): Promise<string> {
  if (file.size > MAX_MUSIC_MB * 1024 * 1024) throw new Error(MUSIC_TOO_LARGE);
  const [a, b, c] = new Uint8Array(await file.slice(0, 3).arrayBuffer());
  const tagged = a === 0x49 && b === 0x44 && c === 0x33;
  if (!tagged && !(a === 0xff && (b & 0xe6) === 0xe2)) throw new Error(NOT_MUSIC);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(ERROR_CODES.UNKNOWN_FILE_TYPE));
    reader.readAsDataURL(new Blob([file], { type: "audio/mpeg" }));
  });
}
