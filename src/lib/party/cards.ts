import { blankProduct, PricePack, Product } from "./packs";

export type CardKind = "magic" | "pokemon";

export interface CardResult {
  card: string;
  name: string;
  set: string;
  year: string;
  rarity: string;
  /** Missing when the price is only known after picking the card. */
  cents?: number;
}

export type CardPack = Pick<PricePack, "credit" | "currency" | "products">;

export const cardKinds: { id: CardKind; title: string; randomTitle: string }[] = [
  { id: "magic", title: "Magic cards", randomTitle: "Random Magic cards" },
  { id: "pokemon", title: "Pokémon cards", randomTitle: "Random Pokémon cards" },
];

export const RANDOM_CARDS = 10;

export const cardImage = (card: string) => `/api/party/card/${encodeURIComponent(card)}/image`;

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

export const searchCards = (kind: CardKind, query: string, signal: AbortSignal) =>
  getJson<CardResult[]>(`/api/party/cards/${kind}?q=${encodeURIComponent(query)}`, signal);

export const getCard = (card: string) => getJson<CardPack>(`/api/party/card/${encodeURIComponent(card)}`);

export const randomCards = (kind: CardKind, count: number) =>
  getJson<CardPack>(`/api/party/cards/${kind}?random=${count}`);

const isBlank = (product: Product) =>
  Object.entries(blankProduct()).every(([key, value]) => product[key] === value) && !product.image;

/** Card prices are in dollars, so they cannot join a pack that is priced in something else. */
export function addCards(pack: PricePack, cards: CardPack): PricePack | null {
  const products = pack.products.filter((product) => !isBlank(product));
  if (products.length && pack.currency !== cards.currency) return null;
  const credits = [pack.credit, cards.credit].filter((credit, i, all) => credit && all.indexOf(credit) === i);
  return {
    ...pack,
    currency: cards.currency,
    products: [...products, ...cards.products],
    credit: credits.join(" "),
  };
}
