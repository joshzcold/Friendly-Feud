import { ERROR_CODES } from "@/i18n/errorCodes";
import { PartyGameId } from "@/types/party";
import { isPicture } from "./pictures";

/** Kept below maxHostMessageSize in backend/party/server.go, which also has to fit the envelope around the pack. */
export const MAX_PACK_BYTES = 20 * 1024 * 1024;
export const MAX_SEAMS = 8;
export const MAX_GEMS = 6;
const MAX_PHRASE_BYTES = 120;
const MAX_CREDIT_BYTES = 300;
const MAX_PRICE_CENTS = 100_000_000;
const DEFAULT_GEMS = 4;

// Unknown fields are kept, so opening and saving a file never drops anything the creator cannot edit.
type Extra = Record<string, unknown>;

export type Puzzle = Extra & { hint: string; phrase: string };
export type Product = Extra & {
  name: string;
  blurb: string;
  icon: string;
  /** A picture as a data URL, shown instead of the emoji. */
  image?: string;
  /** A trading card such as "magic:195297". Its picture is used when there is no image. */
  card?: string;
  price: number | "";
};
export type Clue = Extra & { question: string; answer: string };
export type Seam = Extra & { name: string; gems: Clue[] };

/** `rounds` works as in PricePack. */
export type WheelPack = Extra & { puzzles: Puzzle[]; rounds?: number };
export type PricePack = Extra & {
  currency: string;
  products: Product[];
  /** How many random items to play. 0 or missing plays them all in order. */
  rounds?: number;
  credit?: string;
};
export type LastDig = Clue & { topic: string };
export type QuarryPack = Extra & {
  seams: Seam[];
  last: LastDig;
  /** More endings. One is picked at random from these and `last`. */
  lasts?: LastDig[];
  /** How many random topics to play. 0 or missing plays them all in order. */
  topics?: number;
};

export interface PackByGame {
  wheel: WheelPack;
  price: PricePack;
  quarry: QuarryPack;
}

/** Maps a field id to the translation key of what is wrong with it. */
export type PackErrors = Record<string, string>;

export const blankPuzzle = (): Puzzle => ({ hint: "", phrase: "" });
export const blankProduct = (): Product => ({ name: "", blurb: "", icon: "", price: "" });
export const blankClue = (): Clue => ({ question: "", answer: "" });
export const blankSeam = (): Seam => ({ name: "", gems: Array.from({ length: DEFAULT_GEMS }, blankClue) });

export const blankPack: { [G in PartyGameId]: () => PackByGame[G] } = {
  wheel: () => ({ puzzles: [blankPuzzle()] }),
  price: () => ({ currency: "USD", products: [blankProduct()] }),
  quarry: () => ({ seams: [blankSeam()], last: { topic: "", ...blankClue() } }),
};

const isObject = (value: unknown): value is Extra =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === "string" ? value : "");
const bytes = (value: string) => new TextEncoder().encode(value).length;
const objects = (value: unknown) => (Array.isArray(value) ? value.filter(isObject) : []);
const toClue = (value: Extra): Clue => ({ ...value, question: text(value.question), answer: text(value.answer) });

const toLast = (value: Extra): LastDig => ({ ...toClue(value), topic: text(value.topic) });
const toCount = (value: unknown) => (typeof value === "number" ? value : 0);

export type OpenedPack = { [G in PartyGameId]: { game: G; pack: PackByGame[G] } }[PartyGameId];

/** Works out which game a file is for. Missing fields become blanks, so a half finished file can be completed. */
export function openPack(data: unknown): OpenedPack {
  if (isObject(data)) {
    if (Array.isArray(data.puzzles)) {
      const puzzles = objects(data.puzzles).map((p) => ({ ...p, hint: text(p.hint), phrase: text(p.phrase) }));
      const pack: WheelPack = { ...data, puzzles };
      if ("rounds" in data) pack.rounds = toCount(data.rounds);
      return { game: "wheel", pack };
    }
    if (Array.isArray(data.products)) {
      const products = objects(data.products).map((p) => ({
        ...p,
        name: text(p.name),
        blurb: text(p.blurb),
        icon: text(p.icon),
        price: typeof p.price === "number" ? p.price : ("" as const),
        ...("image" in p && { image: text(p.image) }),
        ...("card" in p && { card: text(p.card) }),
      }));
      const pack: PricePack = { ...data, currency: text(data.currency) || "USD", products };
      if ("rounds" in data) pack.rounds = toCount(data.rounds);
      if ("credit" in data) pack.credit = text(data.credit);
      return { game: "price", pack };
    }
    if (Array.isArray(data.seams)) {
      const seams = objects(data.seams).map((s) => ({ ...s, name: text(s.name), gems: objects(s.gems).map(toClue) }));
      const pack: QuarryPack = { ...data, seams, last: toLast(isObject(data.last) ? data.last : {}) };
      if ("lasts" in data) pack.lasts = objects(data.lasts).map(toLast);
      if ("topics" in data) pack.topics = toCount(data.topics);
      return { game: "quarry", pack };
    }
  }
  throw new Error(ERROR_CODES.PARTY_BAD_PACK);
}

/** The same pattern as cardRef in backend/party/cards.go. */
export const isCard = (card: unknown): card is string =>
  typeof card === "string" && /^(magic:[0-9]{1,9}|pokemon:[A-Za-z0-9.]{1,20}-[A-Za-z0-9]{1,12})$/.test(card);

const REQUIRED = "Fill this in";
const NEEDS_ONE = "Add at least one";
const TOO_MANY = "There are too many of these";
const BAD_COUNT = "Use a whole number, no higher than how many there are";

const isCount = (count: unknown, max: number) =>
  Number.isInteger(Number(count ?? 0)) && Number(count ?? 0) >= 0 && Number(count ?? 0) <= max;

const hasLetter = (phrase: string) =>
  [...phrase].some((char) => /^[A-Z]$/.test([...char.normalize("NFD")][0].toUpperCase()));

/** Mirrors each engine's Load in backend/party, so a file that saves here is a file the host can load. */
export const checkPack: { [G in PartyGameId]: (pack: PackByGame[G]) => PackErrors } = {
  wheel: ({ puzzles, rounds }) => {
    const errors: PackErrors = {};
    if (!isCount(rounds, puzzles.length)) errors.rounds = BAD_COUNT;
    if (!puzzles.length) errors.puzzles = NEEDS_ONE;
    puzzles.forEach((puzzle, i) => {
      const phrase = puzzle.phrase.trim().normalize("NFC");
      if (!phrase) errors[`puzzle${i}Phrase`] = REQUIRED;
      else if (!hasLetter(phrase)) errors[`puzzle${i}Phrase`] = "Use at least one letter from A to Z";
      else if (bytes(phrase) > MAX_PHRASE_BYTES) {
        errors[`puzzle${i}Phrase`] = "This text is too long";
      }
    });
    return errors;
  },
  price: ({ currency, products, rounds, credit }) => {
    const errors: PackErrors = {};
    if (!/^[A-Z]{3}$/.test(currency)) errors.currency = "Use a three letter code such as USD";
    if (!isCount(rounds, products.length)) errors.rounds = BAD_COUNT;
    if (bytes(credit ?? "") > MAX_CREDIT_BYTES) errors.credit = "This text is too long";
    if (!products.length) errors.products = NEEDS_ONE;
    products.forEach((product, i) => {
      if (!product.name.trim()) errors[`product${i}Name`] = REQUIRED;
      if (!product.image && product.card && !isCard(product.card)) {
        errors[`product${i}Image`] = "This picture cannot be used";
      }
      if (product.image && !isPicture(product.image)) errors[`product${i}Image`] = "This picture cannot be used";
      const cents = Math.round(Number(product.price) * 100);
      if (!(cents > 0)) errors[`product${i}Price`] = "Enter a price above zero";
      else if (cents > MAX_PRICE_CENTS) errors[`product${i}Price`] = "This price is too high";
    });
    return errors;
  },
  quarry: ({ seams, last, lasts, topics }) => {
    const errors: PackErrors = {};
    const checkClue = (clue: Clue, id: string) => {
      if (!clue.question.trim()) errors[`${id}Question`] = REQUIRED;
      if (!clue.answer.trim()) errors[`${id}Answer`] = REQUIRED;
    };
    if (!seams.length) errors.seams = NEEDS_ONE;
    if (seams.length > MAX_SEAMS && !topics) errors.seams = TOO_MANY;
    if (!isCount(topics, Math.min(seams.length, MAX_SEAMS))) errors.topics = BAD_COUNT;
    seams.forEach((seam, s) => {
      if (!seam.name.trim()) errors[`seam${s}Name`] = REQUIRED;
      if (!seam.gems.length) errors[`seam${s}Gems`] = NEEDS_ONE;
      if (seam.gems.length > MAX_GEMS) errors[`seam${s}Gems`] = TOO_MANY;
      seam.gems.forEach((gem, g) => checkClue(gem, `seam${s}Gem${g}`));
    });
    checkClue(last, "last");
    lasts?.forEach((other, i) => checkClue(other, `last${i + 1}`));
    return errors;
  },
};
