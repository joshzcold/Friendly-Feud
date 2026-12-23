import ControlButton from "@/components/Admin/ControlButton";
import { inputClass, secretClass } from "@/lib/party/styles";
import { GameViewProps, PriceView } from "@/types/party";
import Image from "next/image";
import { FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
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

export function PriceBoard({ view, room, role, players }: GameViewProps<PriceView>) {
  const { t } = useTranslation();
  const money = useMoney(view.currency);
  const [brokenPhoto, setBrokenPhoto] = useState("");
  const photo = view.product?.image !== brokenPhoto && view.product?.image;
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name;
  const revealed = view.phase === "reveal";
  const idle = { ready: t("Waiting for the host to start"), done: t("That was the last item") };

  if (view.phase === "ready" || view.phase === "done") {
    return (
      <div className={css.board}>
        <div className={css.frame}>
          <p className={`${css.slot} ${css.open} ${css.question}`}>{idle[view.phase]}</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <BoardTop text={revealed ? money(view.cents ?? 0) : "?"} id={revealed ? "actualPrice" : undefined}>
        <p className={css.caption}>{t("Item {{number}} of {{total}}", { number: view.number, total: view.total })}</p>
        {!revealed && (
          <p className={css.status} id="priceStatus" aria-live="polite">
            {t("{{number}} of {{total}} guesses locked in", { number: view.locked.length, total: players.length })}
          </p>
        )}
      </BoardTop>
      <div className={css.board}>
        <div className={`${css.frame} ${css.priceFrame}`}>
          <div className={`${css.slot} ${css.open} ${css.product}`} data-photo={Boolean(photo)}>
            {photo ? (
              <span className={css.productPhoto}>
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
              </span>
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
            {revealed
              ? (view.results ?? []).map((result) => (
                  <li key={`result-${result.id}`} className={`${css.slot} ${css.open} ${css.flip}`}>
                    <span>{nameOf(result.id)}</span>
                    <small>
                      {result.bonus && `${t("Spot on")} `}
                      {money(result.cents)}
                    </small>
                    <b data-result={result.bonus ? "right" : undefined}>{result.points}</b>
                  </li>
                ))
              : role !== "player" &&
                players.map((player) => {
                  const locked = view.locked.includes(player.id);
                  return (
                    <li key={player.id} className={css.slot}>
                      <span className={locked ? "" : css.waiting}>{player.name}</span>
                      <b>{locked ? "✓" : ""}</b>
                    </li>
                  );
                })}
          </ol>
        </div>
      </div>
      {view.credit && <p className={css.credit}>{view.credit}</p>}
    </div>
  );
}

export function PriceControls({ view, role, you, move }: GameViewProps<PriceView>) {
  const { t } = useTranslation();
  const money = useMoney(view.currency);
  const [amount, setAmount] = useState("");

  if (view.phase === "ready") return null;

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
            <ControlButton id="priceReveal" variant="primary" size="lg" onClick={() => move("reveal")}>
              {t("Reveal the price")}
            </ControlButton>
          </>
        )}
        {view.phase === "reveal" && (
          <ControlButton id="priceNext" variant="primary" size="lg" onClick={() => move("next")}>
            {view.number === view.total ? t("Finish") : t("Next item")}
          </ControlButton>
        )}
      </div>
    );
  }

  const lockIn = (event: FormEvent) => {
    event.preventDefault();
    const value = Number(amount.trim().replace(",", "."));
    if (!Number.isFinite(value) || value <= 0) {
      toast.error(t("Enter a price above zero"));
      return;
    }
    move("guess", { cents: Math.round(value * 100) });
    setAmount("");
  };
  const mine = view.results?.find((r) => r.id === you);

  return (
    <div className="flex flex-col gap-4">
      {view.phase === "guess" && view.myGuess !== undefined && (
        <p className="text-center text-3xl font-bold text-foreground">
          {t("You guessed {{price}}", { price: money(view.myGuess) })}
        </p>
      )}
      {view.phase === "guess" && view.myGuess === undefined && (
        <form className="flex flex-wrap items-center gap-2" onSubmit={lockIn}>
          <input
            id="priceGuess"
            className={`${inputClass} flex-1`}
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            aria-label={t("Your price")}
            placeholder={t("Your price")}
            onChange={(e) => setAmount(e.target.value)}
          />
          <ControlButton id="priceLock" type="submit" variant="success" size="lg">
            {t("Lock it in")}
          </ControlButton>
        </form>
      )}
      {view.phase === "reveal" && mine && (
        <p className="text-center text-3xl font-bold text-foreground" id="myPoints">
          +{mine.points}
        </p>
      )}
    </div>
  );
}
