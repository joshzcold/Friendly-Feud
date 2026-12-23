import { PartyState, SendMove } from "@/types/party";
import { PriceBoard, PriceControls } from "./PriceGame";
import { QuarryBoard, QuarryControls } from "./QuarryGame";
import { WheelBoard, WheelControls } from "./WheelGame";

interface GameStageProps {
  state: PartyState;
  move: SendMove;
}

export default function GameStage({ state, move }: GameStageProps) {
  const shared = { role: state.role, you: state.you, players: state.players ?? [], move };
  const controls = state.role !== "board";
  return (
    <section className="flex min-w-0 flex-col gap-4" key={state.game}>
      {state.game === "wheel" && (
        <>
          <WheelBoard view={state.view} {...shared} />
          {controls && <WheelControls view={state.view} {...shared} />}
        </>
      )}
      {state.game === "price" && (
        <>
          <PriceBoard view={state.view} {...shared} />
          {controls && <PriceControls view={state.view} {...shared} />}
        </>
      )}
      {state.game === "quarry" && (
        <>
          <QuarryBoard view={state.view} {...shared} />
          {controls && <QuarryControls view={state.view} {...shared} />}
        </>
      )}
    </section>
  );
}
