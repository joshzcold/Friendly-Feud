import { defaultLanguage } from "@/i18n/languages";
import { CircleHelp, LogOut, MonitorPlay, Settings } from "lucide-react";
import Link from "next/link";
import { useTranslation } from "react-i18next";

interface AdminHeaderProps {
  room: string;
  setupOpen: boolean;
  onToggleSetup: () => void;
  quitGame: (host: boolean) => void;
}

const linkButtonClass =
  "inline-flex items-center gap-2 rounded-xl border-2 px-4 py-2.5 font-semibold shadow-sm transition-colors";

export default function AdminHeader({ room, setupOpen, onToggleSetup, quitGame }: AdminHeaderProps) {
  const { t } = useTranslation();

  return (
    <header className="flex flex-col items-center justify-between gap-4 rounded-2xl border-2 border-secondary-500 bg-secondary-200 p-4 shadow-sm xl:flex-row">
      <div className="flex flex-row items-center gap-4">
        <div className="flex flex-col items-center rounded-xl bg-primary-700 px-5 py-2 text-white shadow">
          <span className="text-xs font-semibold uppercase tracking-widest opacity-80">{t("Room Code")}</span>
          <span id="roomCodeText" className="text-5xl font-black uppercase leading-none tracking-wider">
            {room}
          </span>
        </div>
        <p className="max-w-56 text-sm text-foreground opacity-80">
          {t("Players join from their phone with this code.")}
        </p>
      </div>

      <nav className="flex flex-row flex-wrap items-center justify-center gap-2">
        <Link
          href="/game"
          target="_blank"
          id="openGameWindowButton"
          className={`${linkButtonClass} border-success-900 bg-success-700 text-white hover:bg-success-900`}
        >
          <MonitorPlay size={20} />
          {t("Open Game Window")}
        </Link>
        <button
          id="settingsButton"
          type="button"
          aria-expanded={setupOpen}
          aria-controls="settingsPanel"
          onClick={onToggleSetup}
          className={`${linkButtonClass} ${
            setupOpen
              ? "border-primary-900 bg-primary-700 text-white"
              : "border-secondary-700 bg-secondary-300 text-foreground hover:bg-secondary-500"
          }`}
        >
          <Settings size={20} />
          {t("Game Setup")}
        </button>
        <Link
          href={`/docs/${defaultLanguage}/help`}
          id="helpDocsButton"
          target="_blank"
          className={`${linkButtonClass} border-secondary-700 bg-secondary-300 text-foreground hover:bg-secondary-500`}
        >
          <CircleHelp size={20} />
          <span className="capitalize">{t("help")}</span>
        </Link>
        <button
          id="quitButton"
          type="button"
          onClick={() => quitGame(true)}
          className={`${linkButtonClass} border-failure-900 bg-failure-200 text-foreground hover:bg-failure-300`}
        >
          <LogOut size={20} />
          {t("Quit")}
        </button>
      </nav>
    </header>
  );
}
