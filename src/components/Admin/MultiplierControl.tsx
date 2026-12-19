import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

interface MultiplierInputProps {
  id: string;
  value: number;
  disabled: boolean;
  onCommit: (value: number) => void;
}

function MultiplierInput({ id, value, disabled, onCommit }: MultiplierInputProps) {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <input
      type="number"
      id={id}
      min="1"
      disabled={disabled}
      className="w-14 rounded-lg border-2 border-secondary-700 bg-secondary-200 p-1 text-center text-lg font-bold text-foreground disabled:opacity-50"
      value={draft ?? value}
      onChange={(e) => {
        setDraft(e.target.value);
        const parsed = parseInt(e.target.value);
        if (parsed >= 1) onCommit(parsed);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

interface MultiplierControlProps {
  /** Id of the number input. The label gets the same id with "Input" replaced by "Text". */
  inputId: string;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

/** "Points multiplier  -  x [n]  +" box used by the rounds and the final round. */
export default function MultiplierControl({ inputId, value, onChange, disabled = false }: MultiplierControlProps) {
  const { t } = useTranslation();

  function commit(next: number) {
    onChange(Number.isNaN(next) || next < 1 ? 1 : next);
  }

  return (
    <div className="flex flex-row items-center gap-2 rounded-xl border-2 border-secondary-700 bg-secondary-300 p-1.5">
      <label id={inputId.replace(/Input$/, "Text")} htmlFor={inputId} className="px-1 font-semibold text-foreground">
        {t("Points multiplier")}
      </label>
      <button
        type="button"
        aria-label={t("Decrease multiplier")}
        className="rounded-lg p-1 text-foreground hover:bg-secondary-500 disabled:opacity-30"
        disabled={disabled || value <= 1}
        onClick={() => commit(value - 1)}
      >
        <Minus size={18} />
      </button>
      <span className="text-lg font-bold text-foreground">x</span>
      <MultiplierInput id={inputId} value={value} disabled={disabled} onCommit={commit} />
      <button
        type="button"
        aria-label={t("Increase multiplier")}
        className="rounded-lg p-1 text-foreground hover:bg-secondary-500 disabled:opacity-30"
        disabled={disabled}
        onClick={() => commit(value + 1)}
      >
        <Plus size={18} />
      </button>
    </div>
  );
}
