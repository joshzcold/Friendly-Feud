import { PartyPlayer, PartyState } from "@/types/party";
import { useTranslation } from "react-i18next";
import Monitor from "./Monitor";
import css from "./party.module.css";

interface ScoreboardProps {
  state: PartyState;
  players?: PartyPlayer[];
}

export default function Scoreboard({ state, players = state.players ?? [] }: ScoreboardProps) {
  const { t } = useTranslation();
  const active = state.game === "wheel" ? state.view.turn : state.game === "quarry" ? state.view.buzzed : "";
  return (
    <ul className={css.scores}>
      {players.map((player) => (
        <li key={player.id} data-offline={!player.connected}>
          <Monitor text={t("number", { count: player.score })} active={player.id === active} />
          <p>{player.name}</p>
        </li>
      ))}
    </ul>
  );
}
