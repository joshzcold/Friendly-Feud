import { PartyGameId } from "@/types/party";
import { WandSparkles, Zap } from "lucide-react";

export const partyGames: { id: PartyGameId; title: string; blurb: string }[] = [
  {
    id: "wheel",
    title: "Wheel of Competition",
    blurb: "Spin for points, guess letters and solve the hidden phrase",
  },
  {
    id: "price",
    title: "The Price is Close",
    blurb: "Everyone guesses the price at once and the closest guesses score the most",
  },
  {
    id: "quarry",
    title: "Quiz Quarry",
    blurb: "Pick a topic, dig for gems and buzz in with the answer",
  },
];

/** Ways to host The Price is Close with trading cards. */
export const cardGames = [
  {
    pack: "price-magic",
    cards: "magic",
    icon: WandSparkles,
    subtitle: "Magic: The Gathering",
    blurb: "Guess what real Magic cards sell for",
  },
  {
    pack: "price-pokemon",
    cards: "pokemon",
    icon: Zap,
    subtitle: "Pokémon",
    blurb: "Guess what real Pokémon cards sell for",
  },
] as const;

export const pricePacks = [
  { id: "price", title: "Household items" },
  { id: "price-magic", title: "Magic cards" },
  { id: "price-pokemon", title: "Pokémon cards" },
];
