import ThemeSwitcher from "@/components/Admin/ThemeSwitcher";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { ERROR_CODES } from "@/i18n/errorCodes";
import { partyGames } from "@/lib/party/games";
import { inputClass } from "@/lib/party/styles";
import { GameTheme } from "@/types/game";
import { PartyGameId } from "@/types/party";
import { useTheme } from "next-themes";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import PartyLogo from "./PartyLogo";

interface LobbyProps {
  onHost: (game: PartyGameId) => void;
  onJoin: (room: string, name: string) => void;
}

export default function Lobby({ onHost, onJoin }: LobbyProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [themeState, setThemeState] = useState<GameTheme>({ settings: { theme: theme || "default" } });
  const [room, setRoom] = useState("");
  const [name, setName] = useState("");

  const join = (event: FormEvent) => {
    event.preventDefault();
    if (room.length !== 4) {
      toast.error(t("room code is not correct length, should be 4 characters"));
    } else if (!name.trim()) {
      toast.error(t(ERROR_CODES.MISSING_INPUT, { message: t("name") }));
    } else {
      onJoin(room, name.trim());
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 p-5">
      <div className="flex w-full flex-col items-center justify-between gap-2 sm:flex-row">
        <LanguageSwitcher />
        <ThemeSwitcher game={themeState} setGame={setThemeState} send={() => {}} />
        <Link className="rounded bg-secondary-500 px-5 py-2 text-lg text-foreground hover:shadow-md" href="/">
          {t("Friendly Feud")}
        </Link>
      </div>
      <h1>
        <PartyLogo title={t("Party games")} className="mx-auto w-full max-w-md" />
      </h1>
      <form className="flex flex-col gap-5" onSubmit={join}>
        <label className="flex flex-col">
          <span className="px-2 uppercase text-foreground">{t("room code")}</span>
          <input
            id="partyRoomInput"
            className={`${inputClass} uppercase`}
            value={room}
            maxLength={4}
            autoComplete="off"
            placeholder={t("4 letter room code")}
            onChange={(e) => setRoom(e.target.value.toUpperCase())}
          />
        </label>
        <label className="flex flex-col">
          <span className="flex justify-between px-2 text-foreground">
            {t("name")}
            <span aria-hidden="true">{12 - name.length}</span>
          </span>
          <input
            id="partyNameInput"
            className={`${inputClass} uppercase`}
            value={name}
            maxLength={12}
            placeholder={t("enter your name")}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button
          id="partyJoin"
          className="rounded-md bg-success-300 p-4 text-2xl uppercase text-foreground shadow-md hover:shadow-lg"
        >
          {t("play")}
        </button>
      </form>
      <section>
        <h2 className="mb-3 text-center text-2xl text-foreground">{t("Or host a game")}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {partyGames.map((game) => (
            <button
              key={game.id}
              id={`host-${game.id}`}
              className="flex flex-col items-center gap-3 rounded-2xl border-2 border-secondary-500 bg-secondary-200 p-4 text-center text-foreground shadow-sm hover:shadow-lg"
              onClick={() => onHost(game.id)}
            >
              <PartyLogo title={t(game.title)} className="w-full max-w-64" />
              <span>{t(game.blurb)}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
