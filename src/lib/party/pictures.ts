import { ERROR_CODES } from "@/i18n/errorCodes";

// The same rules as the Feud logo upload in TitleLogoUpload.tsx.
export const PICTURE_TYPES = "image/png, image/jpeg, image/gif";
export const MAX_PICTURE_MB = Number(process.env.NEXT_PUBLIC_MAX_IMAGE_UPLOAD_SIZE_MB) || 2;
/** The server's own limit, maxPictureBytes in backend/party/picture.go. */
const SERVER_MAX_BYTES = 2098 * 1024;

/** Finds the type from the first bytes, because a file name or a data URL can claim anything. */
function pictureType(head: string) {
  if (head.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (head.startsWith("GIF87a") || head.startsWith("GIF89a")) return "image/gif";
  if (head.startsWith("\xff\xd8\xff")) return "image/jpeg";
  return null;
}

export function isPicture(url: string) {
  const [head, body] = url.split(",", 2);
  if (!/^data:image\/[^;]*;base64$/.test(head) || !body || (body.length * 3) / 4 > SERVER_MAX_BYTES + 2) return false;
  try {
    return pictureType(atob(body.slice(0, 16))) !== null;
  } catch {
    return false;
  }
}

/** Turns an uploaded file into a data URL. Throws an error code when the file breaks the rules. */
export async function readPicture(file: File): Promise<string> {
  if (file.size > Math.min(MAX_PICTURE_MB * 1024 * 1024, SERVER_MAX_BYTES)) {
    throw new Error(ERROR_CODES.IMAGE_TOO_LARGE);
  }
  const head = String.fromCharCode(...new Uint8Array(await file.slice(0, 8).arrayBuffer()));
  const type = pictureType(head);
  if (!type) throw new Error(ERROR_CODES.UNKNOWN_FILE_TYPE);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(ERROR_CODES.UNKNOWN_FILE_TYPE));
    reader.readAsDataURL(new Blob([file], { type }));
  });
}
