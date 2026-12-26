import ControlButton from "@/components/Admin/ControlButton";
import { MAX_PRICE, readPrice } from "@/lib/party/price";
import { inputClass, secretClass } from "@/lib/party/styles";
import { rollMs, useHold, useRollUp } from "@/lib/party/useMoment";
import { GameViewProps, PriceView } from "@/types/party";
import Image from "next/image";
import { CSSProperties, FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import BoardFrame, { Ending, Podium } from "./fx/BoardFrame";
import Critter from "./fx/Critter";
import { BoardTop } from "./Monitor";
import css from "./party.module.css";

function useMoney(currency: string) {
  const { i18n } = useTranslation();
  return (cents: number) =>
    new Intl.NumberFormat(i18n.language, {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      maximumFractionDigits: 0,
    }).format(cents / 100);
}

export function PriceBoard({ view, room, codeHidden, role, you, players }: GameViewProps<PriceView>) {
  const { t } = useTranslation();
  const money = useMoney(view.currency);
  const [brokenPhoto, setBrokenPhoto] = useState("");
  const [zoomed, setZoomed] = useState(false);
  const photo = view.product?.image !== brokenPhoto && view.product?.image;
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? "";
  const revealed = view.phase === "reveal";
  const cents = view.cents ?? 0;
  const { value, live } = useRollUp(revealed ? cents : undefined);
  const rolling = revealed && value !== cents;
  const results = (view.results ?? []).filter((result) => nameOf(result.id));
  // A phone has no room for a long list, so it shows the best few and its own player.
  const short = role === "player" && results.length > 4;
  const listed = short ? results.filter((result, i) => i < 3 || result.id === you) : results;
  const guesses = results
    .filter((result) => !result.skipped && (!short || result.id === you))
    .sort((a, b) => a.cents - b.cents);
  // Phones that went away should not keep everyone waiting.
  const guessing = players.filter((player) => player.connected || view.locked.includes(player.id)).length;
  const allIn = guessing > 0 && view.locked.length >= guessing;

  const set = view.cards ? "cards" : "shop";
  if (view.phase === "ready" || view.phase === "done") {
    return (
      <BoardFrame
        set={set}
        className={view.phase === "done" ? css.ending : ""}
        head={view.phase === "done" && <Ending players={players} you={you} id="priceEnding" />}
      >
        {view.phase === "done" && players.length > 0 ? (
          <Podium players={players} />
        ) : (
          <p className={`${css.slot} ${css.open} ${css.question}`}>
            {view.phase === "done" && "🏁"}
            {view.phase === "ready" &&
              (role === "host" ? t("Start when everyone has joined") : t("Waiting for the host to start"))}
          </p>
        )}
      </BoardFrame>
    );
  }

  const head = (
    <BoardTop
      monitor={{
        text: revealed ? money(value) : "?",
        reserve: revealed ? money(cents) : undefined,
        id: revealed ? "actualPrice" : undefined,
        active: revealed && !rolling,
      }}
    >
      <p className={css.caption}>{t("Item {{number}} of {{total}}", { number: view.number, total: view.total })}</p>
      {!revealed && (
        <p className={css.status} id="priceStatus" aria-live="polite">
          {allIn
            ? t("Everyone is in!")
            : guessing
              ? t("{{number}} of {{total}} guesses locked in", { number: view.locked.length, total: guessing })
              : codeHidden
                ? t("Waiting for players")
                : t("Join with room code {{room}}", { room })}
        </p>
      )}
    </BoardTop>
  );

  return (
    <div>
      <BoardFrame
        set={set}
        head={head}
        tone={allIn && !revealed ? "go" : undefined}
        className={css.priceFrame}
        starMood={results[0]?.bonus ? "party" : "happy"}
        star={revealed && !rolling && results[0]?.points ? results[0].id : undefined}
      >
        <div
          key={view.number}
          className={`${css.slot} ${css.open} ${css.product}`}
          data-photo={Boolean(photo)}
          data-large={Boolean(view.cards) && players.length <= 4}
        >
          {photo ? (
            <button
              type="button"
              className={css.productPhoto}
              data-zoomed={zoomed}
              aria-label={zoomed ? t("Make the picture smaller") : t("Make the picture larger")}
              onClick={() => setZoomed(!zoomed)}
            >
              <Image
                key={photo}
                id="productPhoto"
                src={`/api/party/pictures/${room}/${photo}`}
                alt=""
                fill
                unoptimized
                priority
                onError={() => setBrokenPhoto(photo)}
              />
            </button>
          ) : (
            <span className={css.productIcon} aria-hidden="true">
              {view.product?.icon || "📦"}
            </span>
          )}
          <div className={css.productText}>
            <h2>{view.product?.name}</h2>
            <p>{view.product?.blurb}</p>
          </div>
        </div>
        <ol className={css.rows}>
          {rolling &&
            guesses.map((guess) => (
              <li
                key={`guess-${guess.id}`}
                className={`${css.slot} ${css.climbing}`}
                data-passed={value >= guess.cents}
              >
                <Critter seed={guess.id} mood="tense" className={css.rowCritter} />
                <span>{nameOf(guess.id)}</span>
                <b>{money(guess.cents)}</b>
              </li>
            ))}
          {rolling
            ? null
            : revealed
              ? listed.map((result, i) => (
                  <li
                    key={`result-${result.id}`}
                    className={`${css.slot} ${css.open} ${live ? css.dealt : ""}`}
                    style={{ "--order": i, "--roll": "0ms" } as CSSProperties}
                  >
                    <Critter seed={result.id} mood={result.bonus ? "happy" : "idle"} className={css.rowCritter} />
                    <span>{nameOf(result.id)}</span>
                    <small>
                      {result.bonus && `${result.cents === cents ? t("Spot on") : t("So close")} `}
                      {result.skipped ? t("No guess") : money(result.cents)}
                    </small>
                    <b data-result={result.bonus ? "right" : undefined}>{t("number", { count: result.points })}</b>
                  </li>
                ))
              : role !== "player" &&
                players.map((player) => {
                  const locked = view.locked.includes(player.id);
                  return (
                    <li key={player.id} className={`${css.slot} ${locked ? css.lockedIn : ""}`}>
                      <Critter seed={player.id} mood={locked ? "happy" : "idle"} className={css.rowCritter} />
                      <span className={locked ? "" : css.waiting}>{player.name}</span>
                      <b>{locked ? "✓" : ""}</b>
                    </li>
                  );
                })}
        </ol>
      </BoardFrame>
      {view.credit && role !== "player" && <p className={css.credit}>{view.credit}</p>}
    </div>
  );
}

export function PriceControls({ view, role, you, players, move }: GameViewProps<PriceView>) {
  const { t } = useTranslation();
  const money = useMoney(view.currency);
  const { i18n } = useTranslation();
  const [amount, setAmount] = useState("");
  const [changing, setChanging] = useState(false);
  const { holding: rolling } = useHold(view, view.phase === "reveal" ? view.number : 0, rollMs(view.cents ?? 0));

  if (view.phase === "ready" || view.phase === "done") return null;

  const waiting = players.some((player) => player.connected && !view.locked.includes(player.id));
  if (role === "host") {
    return (
      <div className="flex flex-col gap-4">
        {view.phase === "guess" && (
          <>
            {!view.hideFromHost && (
              <p className={secretClass}>
                {t("Only you can see this")} <b id="secretPrice">{money(view.cents ?? 0)}</b>
              </p>
            )}
            <ControlButton
              id="priceReveal"
              variant={view.locked.length && !waiting ? "success" : "primary"}
              size="lg"
              onClick={() => move("reveal")}
            >
              {t("Reveal the price")}
            </ControlButton>
          </>
        )}
        {view.phase === "reveal" && (
          <ControlButton id="priceNext" variant="primary" size="lg" disabled={rolling} onClick={() => move("next")}>
            {view.number === view.total ? t("Finish") : t("Next item")}
          </ControlButton>
        )}
      </div>
    );
  }

  const price = readPrice(amount);
  const valid = price > 0 && price <= MAX_PRICE;
  const lockIn = (event: FormEvent) => {
    event.preventDefault();
    // A second tap arrives here with an empty field, right after the first one was sent.
    if (!amount.trim()) return;
    if (!valid) {
      toast.error(t("Enter a price from {{low}} to {{high}}", { low: money(100), high: money(MAX_PRICE * 100) }));
      return;
    }
    move("guess", { cents: Math.round(price * 100) });
    setAmount("");
    setChanging(false);
  };
  const mine = view.results?.find((r) => r.id === you);
  const symbol = new Intl.NumberFormat(i18n.language, {
    style: "currency",
    currency: view.currency,
    currencyDisplay: "narrowSymbol",
  })
    .formatToParts(1)
    .find((part) => part.type === "currency")?.value;
  const locked = view.phase === "guess" && view.myGuess !== undefined && !changing;
  const late = { "--roll": `${rollMs(view.cents ?? 0)}ms` } as CSSProperties;

  return (
    <div className="flex flex-col gap-3 text-center">
      {locked && (
        <>
          <p className="text-3xl font-bold" id="myGuess">
            {t("You guessed {{price}}", { price: money(view.myGuess ?? 0) })}
          </p>
          <ControlButton id="priceChange" onClick={() => setChanging(true)}>
            {t("Change my guess")}
          </ControlButton>
        </>
      )}
      {view.phase === "guess" && !locked && (
        <form className="flex flex-col gap-2" onSubmit={lockIn}>
          <label className={`${inputClass} flex items-center gap-2 focus-within:border-primary-500`}>
            <span aria-hidden="true">{symbol}</span>
            <input
              id="priceGuess"
              className="w-full min-w-0 bg-transparent outline-none"
              inputMode="decimal"
              autoComplete="off"
              value={amount}
              aria-label={t("Your price")}
              placeholder={t("Your price")}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <ControlButton id="priceLock" type="submit" variant="success" size="lg">
            {valid ? t("Lock in {{price}}", { price: money(Math.ceil(price - 1e-9) * 100) }) : t("Lock it in")}
          </ControlButton>
        </form>
      )}
      {view.phase === "reveal" && (
        <>
          {mine && !mine.skipped && (
            <p className="text-2xl">{t("You guessed {{price}}", { price: money(mine.cents) })}</p>
          )}
          {rolling && <p className="text-2xl font-bold">{t("Watch the price climb")}</p>}
          {mine && (
            <p className={`text-3xl font-bold ${rolling ? css.late : ""}`} style={late} id="myPoints">
              {mine.skipped ? t("No guess") : `+${t("number", { count: mine.points })}`}
            </p>
          )}
        </>
      )}
    </div>
  );
}
