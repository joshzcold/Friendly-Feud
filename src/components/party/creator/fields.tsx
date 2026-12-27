import { neutralButtonClass } from "@/lib/party/styles";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { InputHTMLAttributes, ReactNode } from "react";
import { useTranslation } from "react-i18next";

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange"> {
  id: string;
  label: string;
  value: string | number;
  error?: string;
  onChange: (value: string) => void;
}

export function Field({ id, label, error, onChange, className = "", ...rest }: FieldProps) {
  const { t } = useTranslation();
  return (
    <label className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <span className="text-sm font-semibold text-foreground">{label}</span>
      <input
        id={id}
        autoComplete="off"
        className={`min-w-0 rounded-lg border-2 bg-secondary-300 p-2 text-foreground ${error ? "border-failure-700" : "border-secondary-500"}`}
        aria-invalid={Boolean(error)}
        aria-describedby={error && `${id}Error`}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
      />
      {error && <ErrorText id={`${id}Error`}>{t(error)}</ErrorText>}
    </label>
  );
}

export function ErrorText({ id, children }: { id: string; children: ReactNode }) {
  return (
    <span id={id} data-pack-error className="rounded bg-failure-700 px-2 py-0.5 text-sm font-semibold text-white">
      {children}
    </span>
  );
}

const iconButton =
  "rounded-lg border-2 border-secondary-700 bg-secondary-300 p-1.5 text-foreground hover:bg-secondary-500 disabled:cursor-not-allowed disabled:opacity-40";

interface RowActionsProps<T> {
  id: string;
  name: string;
  list: T[];
  index: number;
  onChange: (list: T[]) => void;
}

/** Reorders or removes one entry of a list. */
export function RowActions<T>({ id, name, list, index, onChange }: RowActionsProps<T>) {
  const { t } = useTranslation();
  const move = (to: number) => {
    const next = [...list];
    next.splice(to, 0, ...next.splice(index, 1));
    onChange(next);
  };
  return (
    <div className="flex gap-1">
      <button
        type="button"
        id={`${id}Up`}
        className={iconButton}
        disabled={index === 0}
        aria-label={t("Move {{name}} up", { name })}
        onClick={() => move(index - 1)}
      >
        <ArrowUp size={16} />
      </button>
      <button
        type="button"
        id={`${id}Down`}
        className={iconButton}
        disabled={index === list.length - 1}
        aria-label={t("Move {{name}} down", { name })}
        onClick={() => move(index + 1)}
      >
        <ArrowDown size={16} />
      </button>
      <button
        type="button"
        id={`${id}Remove`}
        className={`${iconButton} !border-failure-900 !bg-failure-200 hover:!bg-failure-500`}
        aria-label={t("Remove {{name}}", { name })}
        onClick={() => onChange(list.filter((_, i) => i !== index))}
      >
        <Trash2 size={16} />
      </button>
    </div>
  );
}

interface AddButtonProps {
  id: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}

export function AddButton({ children, ...rest }: AddButtonProps) {
  return (
    <button
      type="button"
      className={`${neutralButtonClass} self-start disabled:cursor-not-allowed disabled:opacity-40`}
      {...rest}
    >
      <Plus size={18} />
      {children}
    </button>
  );
}

export const replaceAt = <T,>(list: T[], index: number, value: T) =>
  list.map((item, i) => (i === index ? value : item));
