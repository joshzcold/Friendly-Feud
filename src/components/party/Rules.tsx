import { PartyGameId } from "@/types/party";
import { useTranslation } from "react-i18next";

const RULES: Record<PartyGameId, string[]> = {
  wheel: [
    "Stop the power bar to spin, then guess a letter",
    "Slip loses your turn. Spill also loses your points from this round.",
    "Double makes your next letter worth twice as much",
    "Only the player who solves the phrase keeps their points, and gets 500 more",
  ],
  price: [
    "Everyone guesses the price at the same time",
    "The closer you are, the more points you get",
    "A guess that is almost exact earns 500 more",
  ],
  quarry: [
    "Wait for the buzzers to open, then be the first to buzz",
    "A wrong answer costs half of what the gem is worth",
    "Whoever answers right picks the next gem",
  ],
};

/** Shown on phones while everyone waits for the host to start. */
export default function Rules({ game }: { game: PartyGameId }) {
  const { t } = useTranslation();
  return (
    <section id="partyRules" className="rounded-2xl border-2 border-secondary-500 bg-secondary-200 p-4 text-foreground">
      <h2 className="mb-2 text-xl font-bold">{t("How to play")}</h2>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-lg">
        {RULES[game].map((rule) => (
          <li key={rule}>{t(rule)}</li>
        ))}
      </ul>
    </section>
  );
}
