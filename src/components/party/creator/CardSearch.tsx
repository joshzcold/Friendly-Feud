import ControlButton from "@/components/Admin/ControlButton";
import Panel from "@/components/Admin/Panel";
import {
  cardImage,
  CardKind,
  cardKinds,
  CardPack,
  CardResult,
  getCard,
  RANDOM_CARDS,
  randomCards,
  searchCards,
} from "@/lib/party/cards";
import { inputClass } from "@/lib/party/styles";
import { Dices, Search } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/router";
import { KeyboardEvent, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

const SEARCH_DELAY_MS = 200;
const MIN_LETTERS = 2;

interface CardSearchProps {
  onAdd: (cards: CardPack) => void;
}

/** Pokémon sets often hold several cards with the same name, which only their numbers tell apart. */
const cardNumber = (ref: string) => (ref.startsWith("pokemon:") ? `#${ref.slice(ref.lastIndexOf("-") + 1)}` : "");

export default function CardSearch({ onAdd }: CardSearchProps) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const [picked, setPicked] = useState<CardKind>("magic");
  const only = cardKinds.find(({ id }) => id === router.query.cards)?.id;
  const kind = only ?? picked;
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; cards: CardResult[] }>();
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);

  const wanted = query.trim();
  const open = wanted.length >= MIN_LETTERS && found?.query === `${kind}:${wanted}`;
  const cards = open ? found.cards : [];

  useEffect(() => {
    if (wanted.length < MIN_LETTERS) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const results = await searchCards(kind, wanted, abort.signal);
        setFound({ query: `${kind}:${wanted}`, cards: results });
        setActive(0);
      } catch {
        if (!abort.signal.aborted) toast.error(t("Card lookup is not working right now"));
      }
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [kind, wanted, t]);

  const add = async (load: () => Promise<CardPack>, failure: string) => {
    setBusy(true);
    try {
      onAdd(await load());
      setQuery("");
    } catch (error) {
      const missing = error instanceof Error && error.message === "404";
      toast.error(t(missing ? failure : "Card lookup is not working right now"));
    }
    setBusy(false);
  };
  const pick = (card: CardResult) => add(() => getCard(card.card), "This card has no price, pick another one");

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") setQuery("");
    if (!cards.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = (active + (event.key === "ArrowDown" ? 1 : cards.length - 1)) % cards.length;
      setActive(next);
      document.getElementById(`cardOption${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && !busy) {
      event.preventDefault();
      pick(cards[active]);
    }
  };

  const money = (cents: number) =>
    new Intl.NumberFormat(i18n.language, {
      style: "currency",
      currency: "USD",
      currencyDisplay: "narrowSymbol",
    }).format(cents / 100);

  return (
    <Panel icon={<Search size={20} />} title={t("Add trading cards")}>
      <div className="mb-3 flex flex-wrap gap-2">
        {cardKinds
          .filter(({ id }) => !only || id === only)
          .map(({ id, title }) => (
            <ControlButton
              key={id}
              id={`cards-${id}`}
              size="sm"
              active={kind === id}
              aria-pressed={kind === id}
              onClick={() => setPicked(id)}
            >
              {t(title)}
            </ControlButton>
          ))}
        <ControlButton
          id="cardRandom"
          size="sm"
          className="sm:ml-auto"
          icon={<Dices size={18} />}
          disabled={busy}
          onClick={() => add(() => randomCards(kind, RANDOM_CARDS), "Card lookup is not working right now")}
        >
          {t("Add {{number}} random cards", { number: RANDOM_CARDS })}
        </ControlButton>
      </div>
      <div className="relative">
        <input
          id="cardSearch"
          role="combobox"
          aria-label={t("Search for a card")}
          aria-expanded={open}
          aria-controls="cardOptions"
          aria-autocomplete="list"
          aria-activedescendant={cards.length ? `cardOption${active}` : undefined}
          className={`${inputClass} w-full`}
          autoComplete="off"
          maxLength={80}
          placeholder={t("Card name, and a set if you like")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
        />
        {open && (
          <ul
            id="cardOptions"
            role="listbox"
            aria-label={t("Search for a card")}
            className="absolute inset-x-0 top-full z-20 mt-1 max-h-96 overflow-y-auto rounded-xl border-2 border-secondary-500 bg-secondary-200 p-1 shadow-lg"
          >
            {!cards.length && <li className="p-3 text-foreground">{t("No cards found")}</li>}
            {cards.map((card, i) => (
              <li
                key={card.card}
                id={`cardOption${i}`}
                role="option"
                aria-selected={i === active}
                className={`flex cursor-pointer items-center gap-3 rounded-lg p-2 text-foreground ${i === active ? "bg-secondary-500" : ""}`}
                onMouseEnter={() => setActive(i)}
                onClick={() => !busy && pick(card)}
              >
                <span className="relative h-16 w-12 shrink-0">
                  <Image src={cardImage(card.card)} alt="" fill unoptimized loading="lazy" className="object-contain" />
                </span>
                <span className="min-w-0 grow">
                  <b className="block truncate">{card.name}</b>
                  <span className="block truncate text-sm opacity-80">
                    {[card.set, cardNumber(card.card), card.year, card.rarity].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {Boolean(card.cents) && <b>{money(card.cents ?? 0)}</b>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}
