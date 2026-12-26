import ControlButton from "@/components/Admin/ControlButton";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { PriceEditor, QuarryEditor, WheelEditor } from "@/components/party/creator/editors";
import { Field } from "@/components/party/creator/fields";
import css from "@/components/party/party.module.css";
import PartyLogo from "@/components/party/PartyLogo";
import { ERROR_CODES } from "@/i18n/errorCodes";
import { partyGames } from "@/lib/party/games";
import { blankPack, checkPack, MAX_PACK_BYTES, OpenedPack, openPack, PackByGame, PackErrors } from "@/lib/party/packs";
import { neutralButtonClass } from "@/lib/party/styles";
import { PartyGameId } from "@/types/party";
import { FilePlus2, FolderOpen, Lightbulb, Save } from "lucide-react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { ChangeEvent, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

function download(content: string, filename: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([content], { type: "application/json" }));
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

const eachGame = <T,>(value: T): Record<PartyGameId, T> => ({ wheel: value, price: value, quarry: value });

export default function PartyCreatePage() {
  const { t } = useTranslation();
  const { query } = useRouter();
  const [picked, setPicked] = useState<PartyGameId>();
  const [packs, setPacks] = useState<PackByGame>(() => ({
    wheel: blankPack.wheel(),
    price: blankPack.price(),
    quarry: blankPack.quarry(),
  }));
  const [names, setNames] = useState<Record<PartyGameId, string>>({ wheel: "wheel", price: "price", quarry: "quarry" });
  const [unsaved, setUnsaved] = useState(eachGame(false));
  const [checked, setChecked] = useState(eachGame(false));

  const game = picked ?? partyGames.find(({ id }) => id === query.game)?.id ?? "wheel";
  const anyUnsaved = Object.values(unsaved).some(Boolean);

  useEffect(() => {
    if (!anyUnsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [anyUnsaved]);

  const findErrors = (): PackErrors => {
    if (game === "wheel") return checkPack.wheel(packs.wheel);
    if (game === "price") return checkPack.price(packs.price);
    return checkPack.quarry(packs.quarry);
  };
  const errors = checked[game] ? findErrors() : {};

  const edit = <G extends PartyGameId>(id: G, pack: PackByGame[G]) => {
    setPacks((all) => ({ ...all, [id]: pack }));
    setUnsaved((all) => ({ ...all, [id]: true }));
  };

  const replace = ({ game: id, pack }: OpenedPack, name: string) => {
    setPacks((all) => ({ ...all, [id]: pack }));
    setNames((all) => ({ ...all, [id]: name }));
    setUnsaved((all) => ({ ...all, [id]: false }));
    setChecked((all) => ({ ...all, [id]: false }));
    setPicked(id);
  };

  const mayDiscard = (id: PartyGameId) => !unsaved[id] || window.confirm(t("Discard your unsaved changes?"));

  const open = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const opened = openPack(JSON.parse(await file.text()));
      if (mayDiscard(opened.game)) replace(opened, file.name.replace(/\.json$/i, ""));
    } catch {
      toast.error(t("This file is not a party game"));
    }
    input.value = "";
  };

  const openExample = async () => {
    if (!mayDiscard(game)) return;
    try {
      const response = await fetch(`/api/party/packs/${game}`);
      if (!response.ok) throw new Error(response.statusText);
      replace(openPack(await response.json()), game);
    } catch {
      toast.error(t(ERROR_CODES.UNABLE_TO_CONNECT));
    }
  };

  const startOver = () => {
    if (mayDiscard(game)) replace({ game, pack: blankPack[game]() } as OpenedPack, game);
  };

  const save = () => {
    setChecked((all) => ({ ...all, [game]: true }));
    if (Object.keys(findErrors()).length) {
      toast.error(t("Fix the marked fields, then save again"));
      requestAnimationFrame(() =>
        document.querySelector("[data-pack-error]")?.scrollIntoView({ block: "center", behavior: "smooth" })
      );
      return;
    }
    const content = JSON.stringify(packs[game], null, 2);
    if (new Blob([content]).size > MAX_PACK_BYTES) {
      toast.error(t("This game is too large to load"));
      return;
    }
    const name = names[game].trim().replace(/[\\/:*?"<>|]/g, "-") || game;
    download(content, `${name}.json`);
    setUnsaved((all) => ({ ...all, [game]: false }));
  };

  return (
    <main className={css.page}>
      <Head>
        <title>{t("Create New Game")}</title>
      </Head>
      <div className="mx-auto flex max-w-5xl flex-col gap-4 p-4 pb-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <LanguageSwitcher />
          <Link
            id="creatorBack"
            className="rounded bg-secondary-500 px-5 py-2 text-lg text-foreground hover:shadow-md"
            href="/party"
            onClick={(event) => {
              if (anyUnsaved && !window.confirm(t("Discard your unsaved changes?"))) event.preventDefault();
            }}
          >
            {t("Party games")}
          </Link>
        </div>
        <h1 className="text-center text-3xl font-bold text-foreground">{t("Create New Game")}</h1>
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {partyGames.map(({ id, title }) => (
            <button
              key={id}
              id={`create-${id}`}
              aria-pressed={game === id}
              className={`flex justify-center rounded-2xl border-4 bg-secondary-200 p-2 shadow-sm hover:shadow-lg ${game === id ? "border-primary-500" : "border-secondary-500 opacity-70"}`}
              onClick={() => setPicked(id)}
            >
              <PartyLogo game={id} title={t(title)} className="w-full max-w-48" />
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <label className={`${neutralButtonClass} focus-within:ring-4 focus-within:ring-primary-300`}>
            <FolderOpen size={18} />
            {t("Open a saved game")}
            <input id="creatorOpen" className="sr-only" type="file" accept="application/json,.json" onChange={open} />
          </label>
          <ControlButton id="creatorExample" icon={<Lightbulb size={18} />} onClick={openExample}>
            {t("Start from the example")}
          </ControlButton>
          <ControlButton id="creatorNew" icon={<FilePlus2 size={18} />} onClick={startOver}>
            {t("Start over")}
          </ControlButton>
        </div>

        {game === "wheel" && (
          <WheelEditor pack={packs.wheel} errors={errors} onChange={(pack) => edit("wheel", pack)} />
        )}
        {game === "price" && (
          <PriceEditor pack={packs.price} errors={errors} onChange={(pack) => edit("price", pack)} />
        )}
        {game === "quarry" && (
          <QuarryEditor pack={packs.quarry} errors={errors} onChange={(pack) => edit("quarry", pack)} />
        )}

        <div className="flex flex-wrap items-end gap-3 rounded-2xl border-2 border-secondary-500 bg-secondary-200 p-4 shadow-sm">
          <Field
            id="creatorName"
            label={t("File name")}
            className="grow"
            maxLength={80}
            value={names[game]}
            onChange={(name) => setNames((all) => ({ ...all, [game]: name }))}
          />
          <ControlButton id="creatorSave" variant="success" icon={<Save size={20} />} onClick={save}>
            {t("Save to a file")}
          </ControlButton>
          <p className="w-full text-sm text-foreground opacity-80">
            {t("To play it, host this game and load the file in the host console")}
          </p>
        </div>
      </div>
    </main>
  );
}
