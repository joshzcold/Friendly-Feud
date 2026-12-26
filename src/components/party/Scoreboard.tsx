import { Mood } from "@/lib/party/useMoment";
import { PartyPlayer, PartyState } from "@/types/party";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Critter from "./fx/Critter";
import Monitor from "./Monitor";
import css from "./party.module.css";

const REACTION_MS = 2400;

interface ScoreBoxProps {
  player: PartyPlayer;
  active: boolean;
  crowd: Mood;
  /** Points that are not safe yet. */
  bank?: number;
}

function ScoreBox({ player, active, crowd, bank }: ScoreBoxProps) {
  const { t } = useTranslation();
  const [seen, setSeen] = useState(player.score);
  const [change, setChange] = useState({ id: 0, by: 0 });
  if (seen !== player.score) {
    setSeen(player.score);
    // Landing on zero is nearly always the host resetting the scores.
    setChange({ id: change.id + 1, by: player.score === 0 ? 0 : player.score - seen });
  }

  useEffect(() => {
    if (!change.by) return;
    const timer = setTimeout(() => setChange((old) => ({ ...old, by: 0 })), REACTION_MS);
    return () => clearTimeout(timer);
  }, [change]);

  let mood = crowd;
  if (change.by) mood = change.by > 0 ? "happy" : "sad";
  return (
    <li data-offline={!player.connected} data-active={active}>
      <Critter seed={player.id} mood={mood} className={css.scoreCritter} />
      <div className={css.scoreBox}>
        <Monitor text={t("number", { count: player.score })} active={active} />
        {change.by !== 0 && (
          <b key={change.id} className={css.change} data-lost={change.by < 0} aria-hidden="true">
            {change.by > 0 ? "+" : "−"}
            {t("number", { count: Math.abs(change.by) })}
          </b>
        )}
      </div>
      <p>{player.name}</p>
      {Boolean(bank) && (
        <small className={css.bank} title={t("This round")}>
          +{t("number", { count: bank })}
        </small>
      )}
    </li>
  );
}

interface ScoreboardProps {
  state: PartyState;
  players?: PartyPlayer[];
  /** How everyone looks unless their own score has just changed. */
  crowd?: Mood;
}

export default function Scoreboard({ state, players = state.players ?? [], crowd = "idle" }: ScoreboardProps) {
  const active = state.game === "wheel" ? state.view.turn : state.game === "quarry" ? state.view.buzzed : "";
  const bank = state.game === "wheel" && state.view.phase !== "solved" ? state.view.bank : {};
  return (
    <ul className={css.scores}>
      {players.map((player) => (
        <ScoreBox key={player.id} player={player} active={player.id === active} crowd={crowd} bank={bank[player.id]} />
      ))}
    </ul>
  );
}
