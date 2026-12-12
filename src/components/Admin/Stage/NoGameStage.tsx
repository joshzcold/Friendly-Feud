import CreateNewGameButton from "@/components/Admin/CreateNewGameButton";
import GameLoader from "@/components/Admin/GameLoader";
import { WSEvent } from "@/types/game";
import { BookOpen } from "lucide-react";
import { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";

interface NoGameStageProps {
  gameSelector: string[];
  send: (data: WSEvent) => void;
  setCsvFileUpload: Dispatch<SetStateAction<File | null>>;
  setCsvFileUploadText: Dispatch<SetStateAction<string>>;
}

export default function NoGameStage(props: NoGameStageProps) {
  const { t } = useTranslation();

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-5 py-10 text-center">
      <BookOpen size={48} className="text-primary-700" />
      <div>
        <h2 className="text-3xl font-bold text-foreground">{t("Pick your questions")}</h2>
        <p className="mt-2 text-lg text-foreground opacity-70">
          {t("Choose a ready-made question set, upload your own file, or make a new one.")}
        </p>
      </div>
      <div className="w-full">
        <GameLoader {...props} />
      </div>
      <CreateNewGameButton />
    </div>
  );
}
