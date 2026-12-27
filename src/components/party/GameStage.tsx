import { PartyState, SendMove } from "@/types/party";
import { PriceBoard, PriceControls } from "./PriceGame";
import { QuarryBoard, QuarryControls } from "./QuarryGame";
import Rules from "./Rules";
import { WheelBoard, WheelControls } from "./WheelGame";

interface GameProps {
  state: PartyState;
  move: SendMove;
}

const sharedProps = ({ state, move }: GameProps) => ({
  room: state.room,
  codeHidden: state.codeHidden && state.role === "board",
  role: state.role,
  you: state.you,
  players: state.players ?? [],
  move,
});

export function GameBoard(props: GameProps) {
  const { state } = props;
  const shared = sharedProps(props);
  if (state.game === "wheel") return <WheelBoard view={state.view} {...shared} />;
  if (state.game === "price") return <PriceBoard view={state.view} {...shared} />;
  return <QuarryBoard view={state.view} {...shared} />;
}

export function GameControls(props: GameProps) {
  const { state } = props;
  const shared = sharedProps(props);
  if (state.role === "player" && state.view.phase === "ready") return <Rules game={state.game} />;
  if (state.game === "wheel") return <WheelControls view={state.view} {...shared} />;
  if (state.game === "price") return <PriceControls view={state.view} {...shared} />;
  return <QuarryControls view={state.view} {...shared} />;
}
