import { partyGames } from "@/lib/party/games";
import { PartyState } from "@/types/party";
import { useTranslation } from "react-i18next";
import PartyLogo from "./PartyLogo";

export const mediaUrl = (room: string, id: string) => `/api/party/media/${room}/${id}`;

/** The host's own logo, or the logo of the game when there is none. */
export default function RoomLogo({ state, className = "" }: { state: PartyState; className?: string }) {
  const { t } = useTranslation();
  const title = t(partyGames.find((game) => game.id === state.game)?.title ?? "");
  if (state.logo) {
    return (
      <img
        src={mediaUrl(state.room, state.logo)}
        alt={title}
        className={`object-contain ${className}`}
        data-custom-logo
      />
    );
  }
  return (
    <PartyLogo
      game={state.game}
      cards={state.game === "price" ? state.view.cards : ""}
      title={title}
      className={className}
    />
  );
}
