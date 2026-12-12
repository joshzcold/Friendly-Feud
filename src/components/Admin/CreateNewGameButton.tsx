import { FilePlus } from "lucide-react";
import Link from "next/link";
import { useTranslation } from "react-i18next";

export default function CreateNewGameButton() {
  const { t } = useTranslation();
  return (
    <Link
      href="/new"
      id="createNewGameButton"
      target="_blank"
      className="inline-flex items-center gap-2 rounded-xl border-2 border-primary-900 bg-primary-200 px-4 py-2.5 font-semibold text-foreground shadow-sm hover:bg-primary-300"
    >
      <FilePlus size={20} />
      {t("Create New Game")}
    </Link>
  );
}
