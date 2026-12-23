import { PartyGameId } from "@/types/party";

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
