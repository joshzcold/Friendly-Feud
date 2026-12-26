import { placeOf, winnersOf } from "@/lib/party/ranking";
import { Moment, Mood, moodOf } from "@/lib/party/useMoment";
import { PartyPlayer } from "@/types/party";
import { ComponentProps, createContext, ReactNode, useContext } from "react";
import { useTranslation } from "react-i18next";
import partyCss from "../party.module.css";
import Backdrop, { SetName } from "./Backdrop";
import Critter from "./Critter";
import css from "./fx.module.css";
import Mascot from "./Mascot";

interface Cast {
  mascot: ComponentProps<typeof Mascot>["id"] | null;
  moment: Moment;
}

/** Only the big screen provides this, so phones and the host console stay free of large characters. */
export const CastContext = createContext<Cast | null>(null);

interface BoardFrameProps extends ComponentProps<"div"> {
  set: SetName;
  /** How many layers of rock the quarry has. */
  layers?: number;
  head?: ReactNode;
  /** Colors the bar at the top: "go" when it is this player's move, "alert" when somebody buzzed. */
  tone?: "go" | "alert";
  /** The player in the spotlight, whose character stands beside the mascot. */
  star?: string;
  starMood?: Mood;
}

export default function BoardFrame({
  set,
  layers,
  head,
  tone,
  star,
  starMood = "idle",
  className = "",
  ...props
}: BoardFrameProps) {
  const cast = useContext(CastContext);
  const mood = cast ? moodOf(cast.moment) : "idle";
  return (
    <div className={partyCss.board}>
      {cast?.mascot && <Mascot id={cast.mascot} mood={mood} className={css.stageLeft} />}
      {cast && star && <Critter key={star} seed={star} mood={starMood} className={css.stageRight} />}
      <div className={partyCss.frame} data-set={set}>
        {head && (
          <header className={partyCss.head} data-tone={tone}>
            {head}
          </header>
        )}
        <div className={partyCss.stage}>
          <Backdrop set={set} layers={layers} />
          <div className={`${partyCss.body} ${className}`} {...props} />
        </div>
      </div>
    </div>
  );
}

const STEPS = [1, 0, 2];

/** Names the winner above the podium, and tells each player their own place. */
export function Ending({ players, you, id }: { players: PartyPlayer[]; you: string; id?: string }) {
  const { t, i18n } = useTranslation();
  const winners = winnersOf(players);
  const me = players.find((player) => player.id === you);
  const names = new Intl.ListFormat(i18n.language).format(winners.map((player) => player.name));
  let headline = t("The game is over");
  if (winners.length === 1) headline = t("{{name}} wins!", { name: names });
  else if (winners.length > 1 && winners.length <= 3) headline = t("A tie between {{names}}", { names });
  return (
    <div className={partyCss.topText}>
      <p className={`${partyCss.caption} ${partyCss.headline}`} id={id}>
        {headline}
      </p>
      {me && (
        <p className={partyCss.status} id="myPlace">
          {t("You finished in place {{place}} of {{total}}", {
            place: t("number", { count: placeOf(players, me.score) }),
            total: t("number", { count: players.length }),
          })}
        </p>
      )}
    </div>
  );
}

export function Podium({ players }: { players: PartyPlayer[] }) {
  const { t } = useTranslation();
  const ranked = [...players].sort((a, b) => b.score - a.score);
  const others = ranked.slice(STEPS.length);
  return (
    <>
      <ol className={css.podium} id="partyPodium">
        {STEPS.filter((i) => ranked[i]).map((i) => {
          const player = ranked[i];
          const rank = placeOf(players, player.score);
          return (
            <li key={player.id} data-rank={rank}>
              {rank === 1 && (
                <svg viewBox="0 0 60 40" className={css.crown} aria-hidden="true">
                  <path
                    d="M 6 36 L 2 8 L 18 20 L 30 3 L 42 20 L 58 8 L 54 36 Z"
                    fill="#fbbf24"
                    stroke="#000"
                    strokeWidth="3"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
              <Critter seed={player.id} mood={rank === 1 ? "party" : "happy"} className={css.podiumCritter} />
              <span>{player.name}</span>
              <div className={partyCss.slot}>
                <b>{rank}</b>
                <small>{t("number", { count: player.score })}</small>
              </div>
            </li>
          );
        })}
      </ol>
      {others.length > 0 && (
        <p className={css.others} id="partyOthers">
          {others.map((player) => (
            <span key={player.id}>
              {placeOf(players, player.score)}. {player.name} <b>{t("number", { count: player.score })}</b>
            </span>
          ))}
        </p>
      )}
    </>
  );
}
