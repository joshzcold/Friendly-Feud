import ControlButton from "@/components/Admin/ControlButton";
import Panel from "@/components/Admin/Panel";
import ThemeSwitcher from "@/components/Admin/ThemeSwitcher";
import { ERROR_CODES } from "@/i18n/errorCodes";
import { CardKind, cardKinds, RANDOM_CARDS, randomCards } from "@/lib/party/cards";
import { pricePacks } from "@/lib/party/games";
import { MAX_PACK_BYTES } from "@/lib/party/packs";
import { neutralButtonClass, panelButtonClass } from "@/lib/party/styles";
import { useSettling } from "@/lib/party/useMoment";
import { GameTheme } from "@/types/game";
import { PartyState, SendMove } from "@/types/party";
import {
  Dices,
  Download,
  EyeOff,
  FolderOpen,
  LogOut,
  Minus,
  MonitorPlay,
  PencilRuler,
  Plus,
  RotateCcw,
  Tag,
  Users,
  UserX,
} from "lucide-react";
import { useTheme } from "next-themes";
import { ChangeEvent, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { GameBoard, GameControls } from "./GameStage";
import css from "./party.module.css";
import RoundNav from "./RoundNav";
import WindowPanel from "./WindowPanel";

const smallButton = "rounded-lg border-2 p-1.5 text-foreground";

interface HostConsoleProps {
  state: PartyState;
  move: SendMove;
  send: (message: Record<string, unknown> & { action: string }) => void;
}

export default function HostConsole({ state, move, send }: HostConsoleProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [themeState, setThemeState] = useState<GameTheme>({ settings: { theme: theme || "default" } });
  const [dealing, setDealing] = useState(false);
  const players = state.players ?? [];
  const outdatedTheme = Boolean(theme) && theme !== state.theme;
  useEffect(() => {
    if (outdatedTheme) send({ action: "set_theme", name: theme });
  }, [outdatedTheme, theme, send]);
  const { view } = state;
  const settling = useSettling(
    [view.phase, "number" in view ? view.number : "", "buzzed" in view ? view.buzzed : ""].join()
  );
  const cards = state.game === "price" ? state.view.cards : "";
  const defaultPack = cards ? `price-${cards}` : state.game;
  const running = view.phase !== "ready" && view.phase !== "done";
  const mayReplace = () => !running || window.confirm(t("Stop this game and load something else?"));

  const dealRandom = async (kind: CardKind) => {
    if (!mayReplace()) return;
    setDealing(true);
    try {
      send({ action: "load_pack", payload: await randomCards(kind, RANDOM_CARDS) });
    } catch {
      toast.error(t("Card lookup is not working right now"));
    }
    setDealing(false);
  };

  const loadPack = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    if (!mayReplace()) {
      input.value = "";
      return;
    }
    try {
      if (file.size > MAX_PACK_BYTES) throw new Error("pack too large");
      send({ action: "load_pack", payload: JSON.parse(await file.text()) });
    } catch {
      toast.error(t(ERROR_CODES.PARTY_BAD_PACK));
    }
    input.value = "";
  };

  const hideFromMe = (id: string, action: string, label: string) => (
    <label className="flex cursor-pointer flex-row items-center gap-3 text-foreground">
      <input
        id={id}
        type="checkbox"
        className="size-5 shrink-0 cursor-pointer rounded accent-primary-700"
        checked={"hideFromHost" in view && Boolean(view.hideFromHost)}
        onChange={(e) => move(action, { hidden: e.target.checked })}
      />
      {label}
    </label>
  );

  return (
    <div className="flex flex-col gap-3 p-3">
      <header className="flex flex-col items-center justify-between gap-4 rounded-2xl border-2 border-secondary-500 bg-secondary-200 px-4 py-2 shadow-sm lg:flex-row">
        <div className="flex flex-col items-center rounded-xl bg-primary-700 px-5 py-2 text-white shadow">
          <span className="text-xs font-semibold uppercase tracking-widest opacity-80">{t("Room Code")}</span>
          <span id="partyRoomCode" className="text-5xl font-black uppercase leading-none tracking-wider">
            {state.room}
          </span>
        </div>
        <nav className="flex flex-row flex-wrap items-center justify-center gap-2">
          <ThemeSwitcher game={themeState} setGame={setThemeState} send={() => {}} />
          <a
            id="partyOpenBoard"
            className={`${panelButtonClass} border-success-900 bg-success-700 text-white hover:bg-success-900`}
            href={`/party/board?room=${state.room}`}
            target="_blank"
          >
            <MonitorPlay size={20} />
            {t("Open Game Window")}
          </a>
          <button
            id="partyQuit"
            className={`${panelButtonClass} border-failure-900 bg-failure-200 text-foreground hover:bg-failure-500`}
            onClick={() => window.confirm(t("Close the room for everyone?")) && send({ action: "quit" })}
          >
            <LogOut size={20} />
            {t("Quit")}
          </button>
        </nav>
      </header>
      <fieldset disabled={settling} className="contents">
        <RoundNav state={state} move={move} />
      </fieldset>
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <Panel className={css.host}>
          <GameBoard key={state.game} state={state} move={move} />
        </Panel>
        <aside className="flex flex-col gap-3">
          <Panel id="partyControls" className="[&:has(>fieldset:empty)]:hidden">
            <fieldset disabled={settling} className="contents">
              <GameControls key={state.game} state={state} move={move} />
              {view.phase === "done" && (
                <ControlButton
                  id="partyReplay"
                  variant="success"
                  size="lg"
                  className="w-full"
                  icon={<RotateCcw size={20} />}
                  onClick={() => send({ action: "replay" })}
                >
                  {t("Play again")}
                </ControlButton>
              )}
            </fieldset>
          </Panel>
          {state.game === "price" && (
            <Panel icon={<Tag size={20} />} title={t("What to price")}>
              <div className="flex flex-row flex-wrap gap-2">
                {pricePacks
                  .filter(({ id }) => id === defaultPack)
                  .map((pack) => (
                    <ControlButton
                      key={pack.id}
                      id={`pack-${pack.id}`}
                      size="sm"
                      active={state.pack === pack.id}
                      aria-pressed={state.pack === pack.id}
                      onClick={() =>
                        (state.pack !== pack.id || !running) &&
                        mayReplace() &&
                        send({ action: "pick_pack", pack: pack.id })
                      }
                    >
                      {t(pack.title)}
                    </ControlButton>
                  ))}
                {cardKinds
                  .filter(({ id }) => id === cards)
                  .map(({ id, randomTitle }) => (
                    <ControlButton
                      key={id}
                      id={`random-${id}`}
                      size="sm"
                      icon={<Dices size={16} />}
                      disabled={dealing}
                      onClick={() => dealRandom(id)}
                    >
                      {t(randomTitle)}
                    </ControlButton>
                  ))}
              </div>
              <div className="mt-3">
                {hideFromMe("hidePrice", "hide_price", t("Hide the price from me until the reveal"))}
              </div>
            </Panel>
          )}
          {state.game === "wheel" && (
            <Panel icon={<EyeOff size={20} />} title={t("Phrase")}>
              {hideFromMe("hidePhrase", "hide_phrase", t("Hide the phrase from me until the round is over"))}
            </Panel>
          )}
          <Panel
            icon={<Users size={20} />}
            title={<span className="capitalize">{`${t("players")} (${t("number", { count: players.length })})`}</span>}
          >
            {!players.length && (
              <p className="text-sm text-foreground opacity-80">
                {t("Players join at this address with the room code")}
              </p>
            )}
            <ul className="mb-3 flex flex-col gap-1">
              {players.map((player) => (
                <li
                  key={player.id}
                  className={`flex flex-row items-center gap-1 rounded-lg bg-secondary-300 py-1 pl-2 pr-1 text-foreground ${player.connected ? "" : "opacity-50"}`}
                >
                  <span className="min-w-0 grow truncate font-semibold" title={player.name}>
                    {player.name}
                  </span>
                  <b className="px-1">{t("number", { count: player.score })}</b>
                  <button
                    className={`${smallButton} border-secondary-700 bg-secondary-200 hover:bg-secondary-500`}
                    aria-label={t("Take 100 points from {{name}}", { name: player.name })}
                    onClick={() => send({ action: "adjust_score", id: player.id, points: -100 })}
                  >
                    <Minus size={16} />
                  </button>
                  <button
                    className={`${smallButton} border-secondary-700 bg-secondary-200 hover:bg-secondary-500`}
                    aria-label={t("Give 100 points to {{name}}", { name: player.name })}
                    onClick={() => send({ action: "adjust_score", id: player.id, points: 100 })}
                  >
                    <Plus size={16} />
                  </button>
                  <button
                    className={`${smallButton} border-failure-900 bg-failure-200 hover:bg-failure-500`}
                    aria-label={t("Remove {{name}}", { name: player.name })}
                    onClick={() => send({ action: "remove_player", id: player.id })}
                  >
                    <UserX size={16} />
                  </button>
                </li>
              ))}
            </ul>
            <ControlButton
              className="w-full"
              icon={<RotateCcw size={18} />}
              onClick={() => send({ action: "reset_scores" })}
            >
              {t("Reset scores")}
            </ControlButton>
          </Panel>
          <WindowPanel state={state} send={send} />
          <Panel icon={<FolderOpen size={20} />} title={t("Your own content")}>
            <p className="mb-3 text-sm text-foreground opacity-80">
              {t("Download the example, edit it and load it back")}
            </p>
            <div className="flex flex-col gap-2">
              <a
                id="partyCreate"
                className={neutralButtonClass}
                href={`/party/create?game=${state.game}${cards && `&cards=${cards}`}`}
                target="_blank"
              >
                <PencilRuler size={18} />
                {t("Create New Game")}
              </a>
              <a
                className={neutralButtonClass}
                href={`/api/party/packs/${state.pack || defaultPack}`}
                download={`${state.pack || defaultPack}.json`}
              >
                <Download size={18} />
                {t("Download example")}
              </a>
              <label className={`${neutralButtonClass} focus-within:ring-4 focus-within:ring-primary-300`}>
                {t("Load a file")}
                <input
                  id="partyPack"
                  className="sr-only"
                  type="file"
                  accept="application/json,.json"
                  onChange={loadPack}
                />
              </label>
            </div>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
