import Panel from "@/components/Admin/Panel";
import { addCards, cardImage, CardPack } from "@/lib/party/cards";
import {
  blankClue,
  blankProduct,
  blankPuzzle,
  blankSeam,
  Clue,
  isCard,
  LastDig,
  MAX_GEMS,
  MAX_SEAMS,
  PackErrors,
  PricePack,
  QuarryPack,
  Seam,
  WheelPack,
} from "@/lib/party/packs";
import { useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import CardSearch from "./CardSearch";
import { AddButton, ErrorText, Field, replaceAt, RowActions } from "./fields";
import PictureField from "./PictureField";

export interface EditorProps<P> {
  pack: P;
  errors: PackErrors;
  onChange: (pack: P) => void;
}

function ListError({ id, errors }: { id: string; errors: PackErrors }) {
  const { t } = useTranslation();
  return errors[id] ? <ErrorText id={`${id}Error`}>{t(errors[id])}</ErrorText> : null;
}

interface CountFieldProps {
  id: string;
  label: string;
  value?: number;
  max: number;
  errors: PackErrors;
  onChange: (count: number) => void;
}

/** How many of a list to draw at random, or empty to play them all. */
function CountField({ id, value, errors, onChange, ...rest }: CountFieldProps) {
  const { t } = useTranslation();
  return (
    <Field
      id={id}
      type="number"
      min="0"
      step="1"
      placeholder={t("All, in order")}
      value={value || ""}
      error={errors[id]}
      onChange={(count) => onChange(Number(count))}
      {...rest}
    />
  );
}

export function WheelEditor({ pack, errors, onChange }: EditorProps<WheelPack>) {
  const { t } = useTranslation();
  const setPuzzles = (puzzles: WheelPack["puzzles"]) => onChange({ ...pack, puzzles });
  return (
    <>
      <Panel>
        <CountField
          id="rounds"
          label={t("Random puzzles to play")}
          value={pack.rounds}
          max={pack.puzzles.length}
          errors={errors}
          onChange={(rounds) => onChange({ ...pack, rounds })}
        />
      </Panel>
      {pack.puzzles.map((puzzle, i) => {
        const id = `puzzle${i}`;
        const name = t("Puzzle {{number}}", { number: i + 1 });
        const set = (change: Partial<typeof puzzle>) =>
          setPuzzles(replaceAt(pack.puzzles, i, { ...puzzle, ...change }));
        return (
          <Panel
            key={id}
            title={name}
            actions={<RowActions id={id} name={name} list={pack.puzzles} index={i} onChange={setPuzzles} />}
          >
            <div className="grid items-start gap-3 md:grid-cols-[1fr_2fr]">
              <Field id={`${id}Hint`} label={t("Hint")} value={puzzle.hint} onChange={(hint) => set({ hint })} />
              <Field
                id={`${id}Phrase`}
                label={t("Phrase")}
                value={puzzle.phrase}
                error={errors[`${id}Phrase`]}
                onChange={(phrase) => set({ phrase })}
              />
            </div>
          </Panel>
        );
      })}
      <ListError id="puzzles" errors={errors} />
      <AddButton id="addPuzzle" onClick={() => setPuzzles([...pack.puzzles, blankPuzzle()])}>
        {t("Add a puzzle")}
      </AddButton>
    </>
  );
}

export function PriceEditor({ pack, errors, onChange }: EditorProps<PricePack>) {
  const { t } = useTranslation();
  const setProducts = (products: PricePack["products"]) => onChange({ ...pack, products });
  // A lookup takes a moment, so its cards go to the newest pack or they would undo edits made meanwhile.
  const addLatest = useRef<(cards: CardPack) => void>(undefined);
  useEffect(() => {
    addLatest.current = (cards) => {
      const next = addCards(pack, cards);
      if (next) onChange(next);
      else toast.error(t("Card prices are in US dollars, so set the currency to USD first"));
    };
  }, [pack, onChange, t]);
  return (
    <>
      <CardSearch onAdd={(cards) => flushSync(() => addLatest.current?.(cards))} />
      <Panel>
        <div className="grid items-start gap-3 sm:grid-cols-[8rem_12rem_1fr]">
          <Field
            id="currency"
            label={t("Currency")}
            maxLength={3}
            value={pack.currency}
            error={errors.currency}
            onChange={(currency) => onChange({ ...pack, currency: currency.toUpperCase() })}
          />
          <CountField
            id="rounds"
            label={t("Random items to play")}
            value={pack.rounds}
            max={pack.products.length}
            errors={errors}
            onChange={(rounds) => onChange({ ...pack, rounds })}
          />
          <Field
            id="credit"
            label={t("Where the prices come from")}
            value={pack.credit ?? ""}
            error={errors.credit}
            onChange={(credit) => onChange({ ...pack, credit })}
          />
        </div>
      </Panel>
      {pack.products.map((product, i) => {
        const id = `product${i}`;
        const name = t("Item {{number}}", { number: i + 1 });
        const set = (change: Partial<typeof product>) =>
          setProducts(replaceAt(pack.products, i, { ...product, ...change }));
        return (
          <Panel
            key={id}
            title={name}
            actions={<RowActions id={id} name={name} list={pack.products} index={i} onChange={setProducts} />}
          >
            <div className="grid items-start gap-3 sm:grid-cols-[9rem_1fr_10rem]">
              <PictureField
                id={id}
                icon={product.icon}
                image={product.image || (isCard(product.card) ? cardImage(product.card) : undefined)}
                error={errors[`${id}Image`]}
                onIcon={(icon) => set({ icon })}
                onImage={(image) => set(image ? { image } : { image, card: undefined })}
              />
              <Field
                id={`${id}Name`}
                label={t("name")}
                value={product.name}
                error={errors[`${id}Name`]}
                onChange={(value) => set({ name: value })}
              />
              <Field
                id={`${id}Price`}
                label={t("Price")}
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                value={product.price}
                error={errors[`${id}Price`]}
                onChange={(price) => set({ price: price === "" ? "" : Number(price) })}
              />
              <Field
                id={`${id}Blurb`}
                label={t("Description")}
                className="sm:col-span-3"
                value={product.blurb}
                onChange={(blurb) => set({ blurb })}
              />
            </div>
          </Panel>
        );
      })}
      <ListError id="products" errors={errors} />
      <AddButton id="addProduct" onClick={() => setProducts([...pack.products, blankProduct()])}>
        {t("Add an item")}
      </AddButton>
    </>
  );
}

interface ClueFieldsProps<C extends Clue> {
  id: string;
  clue: C;
  errors: PackErrors;
  onChange: (clue: C) => void;
}

function ClueFields<C extends Clue>({ id, clue, errors, onChange }: ClueFieldsProps<C>) {
  const { t } = useTranslation();
  return (
    <div className="grid grow items-start gap-3 md:grid-cols-[2fr_1fr]">
      <Field
        id={`${id}Question`}
        label={t("Question")}
        value={clue.question}
        error={errors[`${id}Question`]}
        onChange={(question) => onChange({ ...clue, question })}
      />
      <Field
        id={`${id}Answer`}
        label={t("Answer")}
        value={clue.answer}
        error={errors[`${id}Answer`]}
        onChange={(answer) => onChange({ ...clue, answer })}
      />
    </div>
  );
}

const GEM_VALUE = 100;

function SeamEditor({ id, seam, errors, onChange }: { id: string } & Omit<EditorProps<Seam>, "pack"> & { seam: Seam }) {
  const { t } = useTranslation();
  const setGems = (gems: Clue[]) => onChange({ ...seam, gems });
  return (
    <div className="flex flex-col gap-3">
      <Field
        id={`${id}Name`}
        label={t("Topic")}
        value={seam.name}
        error={errors[`${id}Name`]}
        onChange={(name) => onChange({ ...seam, name })}
      />
      {seam.gems.map((gem, g) => {
        const value = t("number", { count: (g + 1) * GEM_VALUE });
        return (
          <div
            key={g}
            className="flex flex-wrap items-center gap-3 rounded-xl border-2 md:flex-nowrap border-secondary-500 p-3"
          >
            <b className="w-12 text-center text-xl text-foreground">{value}</b>
            <ClueFields
              id={`${id}Gem${g}`}
              clue={gem}
              errors={errors}
              onChange={(clue) => setGems(replaceAt(seam.gems, g, clue))}
            />
            <RowActions id={`${id}Gem${g}`} name={value} list={seam.gems} index={g} onChange={setGems} />
          </div>
        );
      })}
      <ListError id={`${id}Gems`} errors={errors} />
      <AddButton
        id={`${id}AddGem`}
        disabled={seam.gems.length >= MAX_GEMS}
        onClick={() => setGems([...seam.gems, blankClue()])}
      >
        {t("Add a gem")}
      </AddButton>
    </div>
  );
}

export function QuarryEditor({ pack, errors, onChange }: EditorProps<QuarryPack>) {
  const { t } = useTranslation();
  const setSeams = (seams: Seam[]) => onChange({ ...pack, seams });
  const endings = [pack.last, ...(pack.lasts ?? [])];
  const setEndings = ([last, ...lasts]: LastDig[]) =>
    onChange(lasts.length || pack.lasts ? { ...pack, last, lasts } : { ...pack, last });
  return (
    <>
      <Panel>
        <CountField
          id="topics"
          label={t("Random topics to play")}
          value={pack.topics}
          max={Math.min(pack.seams.length, MAX_SEAMS)}
          errors={errors}
          onChange={(topics) => onChange({ ...pack, topics })}
        />
      </Panel>
      {pack.seams.map((seam, s) => {
        const id = `seam${s}`;
        const name = t("Topic {{number}}", { number: s + 1 });
        return (
          <Panel
            key={id}
            title={name}
            actions={<RowActions id={id} name={name} list={pack.seams} index={s} onChange={setSeams} />}
          >
            <SeamEditor
              id={id}
              seam={seam}
              errors={errors}
              onChange={(next) => setSeams(replaceAt(pack.seams, s, next))}
            />
          </Panel>
        );
      })}
      <ListError id="seams" errors={errors} />
      <AddButton
        id="addSeam"
        disabled={pack.seams.length >= MAX_SEAMS && !pack.topics}
        onClick={() => setSeams([...pack.seams, blankSeam()])}
      >
        {t("Add a topic")}
      </AddButton>
      {endings.map((ending, i) => {
        const id = i ? `last${i}` : "last";
        const name = endings.length > 1 ? `${t("The Last Dig")} ${t("number", { count: i + 1 })}` : t("The Last Dig");
        const set = (next: LastDig) => setEndings(replaceAt(endings, i, next));
        return (
          <Panel
            key={id}
            title={name}
            actions={
              endings.length > 1 && <RowActions id={id} name={name} list={endings} index={i} onChange={setEndings} />
            }
          >
            <div className="flex flex-col gap-3">
              <Field
                id={`${id}Topic`}
                label={t("Topic")}
                value={ending.topic}
                onChange={(topic) => set({ ...ending, topic })}
              />
              <ClueFields id={id} clue={ending} errors={errors} onChange={set} />
            </div>
          </Panel>
        );
      })}
      {endings.length > 1 && (
        <p className="text-sm text-foreground opacity-80">{t("Each game ends with one of these, picked at random")}</p>
      )}
      <AddButton id="addLast" onClick={() => setEndings([...endings, { topic: "", ...blankClue() }])}>
        {t("Add another ending")}
      </AddButton>
    </>
  );
}
