import { ERROR_CODES } from "@/i18n/errorCodes";
import { MAX_PICTURE_MB, PICTURE_TYPES, readPicture } from "@/lib/party/pictures";
import { ImageUp, Trash2 } from "lucide-react";
import Image from "next/image";
import { ChangeEvent, useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ErrorText, Field } from "./fields";

const smallButton =
  "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border-2 px-2 py-1.5 text-sm font-semibold";

interface PictureFieldProps {
  id: string;
  icon: string;
  image?: string;
  error?: string;
  onIcon: (icon: string) => void;
  onImage: (image?: string) => void;
}

/** An emoji or an uploaded photo. The photo wins, and removing it brings the emoji back. */
export default function PictureField({ id, icon, image, error, onIcon, onImage }: PictureFieldProps) {
  const { t } = useTranslation();
  // Reading a file takes a moment, so its result goes to the newest handler or it would undo edits made meanwhile.
  const latest = useRef<typeof onImage>(undefined);
  useEffect(() => {
    latest.current = onImage;
    return () => {
      latest.current = undefined;
    };
  }, [onImage]);

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const picture = await readPicture(file);
      // Applied at once, so typing at the same moment builds on the photo instead of dropping it.
      flushSync(() => latest.current?.(picture));
    } catch (problem) {
      const code = problem instanceof Error ? problem.message : ERROR_CODES.UNKNOWN_FILE_TYPE;
      toast.error(t(code, { message: `${MAX_PICTURE_MB}MB` }));
    }
    input.value = "";
  };

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {image ? (
        <>
          <span className="text-sm font-semibold text-foreground">{t("Photo")}</span>
          <span className="relative block h-28 w-full max-w-36 overflow-hidden rounded-lg border-2 border-secondary-500 bg-white">
            <Image id={`${id}Photo`} src={image} alt={t("Photo")} fill unoptimized className="object-contain" />
          </span>
          {error && <ErrorText id={`${id}ImageError`}>{t(error)}</ErrorText>}
          <button
            type="button"
            id={`${id}PhotoRemove`}
            className={`${smallButton} max-w-36 border-failure-900 bg-failure-200 text-foreground hover:bg-failure-500`}
            onClick={() => onImage(undefined)}
          >
            <Trash2 size={16} />
            {t("Remove photo")}
          </button>
        </>
      ) : (
        <>
          <Field id={`${id}Icon`} label={t("Emoji or photo")} placeholder="📦" value={icon} onChange={onIcon} />
          <label
            className={`${smallButton} border-secondary-700 bg-secondary-300 text-foreground focus-within:ring-4 focus-within:ring-primary-300 hover:bg-secondary-500`}
          >
            <ImageUp size={16} />
            {t("Upload photo")}
            <input id={`${id}PhotoFile`} className="sr-only" type="file" accept={PICTURE_TYPES} onChange={upload} />
          </label>
          <small className="text-foreground opacity-80">{t("(must be smaller than 2MB)")}</small>
        </>
      )}
    </div>
  );
}
