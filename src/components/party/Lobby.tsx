import ThemeSwitcher from "@/components/Admin/ThemeSwitcher";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { ERROR_CODES } from "@/i18n/errorCodes";
import { cardGames, partyGames } from "@/lib/party/games";
import { inputClass } from "@/lib/party/styles";
import { GameTheme } from "@/types/game";
import { PartyGameId } from "@/types/party";
import { useTheme } from "next-themes";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import BetaBadge from "./BetaBadge";
import css from "./party.module.css";
import PartyLogo from "./PartyLogo";

interface LobbyProps {
  previousRoom: string;
  onReturn: () => void;
  onHost: (game: PartyGameId, pack?: string) => void;
  onJoin: (room: string, name: string) => void;
}

interface HostTileProps {
  id: PartyGameId;
  card?: (typeof cardGames)[number];
  onHost: LobbyProps["onHost"];
}

function HostTile({ id, card, onHost }: HostTileProps) {
  const { t } = useTranslation();
  const game = partyGames.find((entry) => entry.id === id)!;
  return (
    <button
      id={`host-${card?.pack ?? id}`}
      className={`${css.hostTile} flex flex-col items-center gap-3 rounded-2xl border-2 border-secondary-500 bg-secondary-200 p-4 text-center text-foreground shadow-sm hover:shadow-lg`}
      onClick={() => onHost(id, card?.pack)}
    >
      <PartyLogo game={id} cards={card?.cards} title={t(game.title)} className={`w-full max-w-64 ${css.tileLogo}`} />
      {card && (
        <b className="flex items-center gap-2 rounded-full bg-primary-700 px-4 py-1 text-white">
          <card.icon size={18} aria-hidden="true" />
          {t(card.subtitle)}
        </b>
      )}
      <span>{t(card?.blurb ?? game.blurb)}</span>
    </button>
  );
}

export default function Lobby({ previousRoom, onReturn, onHost, onJoin }: LobbyProps) {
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
      <div className="order-last flex w-full flex-row flex-wrap items-center justify-center gap-3 rounded-2xl bg-secondary-200 px-4 py-2 sm:order-none sm:justify-between">
        <LanguageSwitcher />
        <ThemeSwitcher game={themeState} setGame={setThemeState} send={() => {}} />
        <Link className="rounded bg-secondary-500 px-5 py-2 text-lg text-foreground hover:shadow-md" href="/">
          {t("Friendly Feud")}
        </Link>
      </div>
      <h1 className="relative mx-auto w-full max-w-56 sm:max-w-md">
        <PartyLogo title={t("Party games")} className="w-full" />
        <BetaBadge className="absolute right-0 top-0 rotate-6 sm:right-4 sm:top-2 sm:text-2xl" />
      </h1>
      {previousRoom && (
        <button
          id="partyReturn"
          className="rounded-md bg-secondary-300 p-3 text-xl text-foreground shadow-md hover:shadow-lg"
          onClick={onReturn}
        >
          {t("Return to room {{room}}", { room: previousRoom })}
        </button>
      )}
      <form
        className="mx-auto flex w-full max-w-xl flex-col gap-5 rounded-2xl bg-secondary-200 p-5 shadow-lg"
        onSubmit={join}
      >
        <label className="flex flex-col">
          <span className="block px-2 text-foreground first-letter:uppercase">{t("room code")}</span>
          <input
            id="partyRoomInput"
            className={`${inputClass} text-center text-4xl font-bold uppercase tracking-[0.3em] placeholder:text-lg placeholder:font-normal placeholder:tracking-normal`}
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
          className="rounded-lg bg-success-700 p-4 text-2xl font-bold uppercase text-white shadow-md hover:bg-success-900"
        >
          {t("play")}
        </button>
      </form>
      <section>
        <h2 className="mb-3 text-center text-2xl font-bold">{t("Or host a game")}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {partyGames.map(({ id }) => (
            <HostTile key={id} id={id} onHost={onHost} />
          ))}
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {cardGames.map((card) => (
            <HostTile key={card.pack} id="price" card={card} onHost={onHost} />
          ))}
        </div>
      </section>
    </div>
  );
}
