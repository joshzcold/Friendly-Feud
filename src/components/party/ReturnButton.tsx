import { useTranslation } from "react-i18next";

interface ReturnButtonProps {
  room: string;
  onReturn: () => void;
}

/** The way back to the seat this browser had in a party room. */
export default function ReturnButton({ room, onReturn }: ReturnButtonProps) {
  const { t } = useTranslation();
  if (!room) return null;
  return (
    <button
      id="partyReturn"
      className="rounded-md bg-secondary-300 p-3 text-xl text-foreground shadow-md hover:shadow-lg"
      onClick={onReturn}
    >
      {t("Return to room {{room}}", { room })}
    </button>
  );
}
