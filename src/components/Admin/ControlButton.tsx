import { ButtonHTMLAttributes, ReactNode } from "react";

export type ControlVariant = "primary" | "success" | "danger" | "warning" | "neutral";
export type ControlSize = "sm" | "md" | "lg";

const VARIANTS: Record<ControlVariant, string> = {
  primary: "border-primary-900 bg-primary-700 text-white hover:bg-primary-900",
  success: "border-success-900 bg-success-700 text-white hover:bg-success-900",
  danger: "border-failure-900 bg-failure-700 text-white hover:bg-failure-900",
  warning: "border-warning-900 bg-warning-500 text-black hover:bg-warning-700",
  neutral: "border-secondary-700 bg-secondary-300 text-foreground hover:bg-secondary-500",
};

const SIZES: Record<ControlSize, string> = {
  sm: "gap-1.5 px-3 py-1.5 text-sm",
  md: "gap-2 px-4 py-2.5 text-base",
  lg: "gap-3 px-5 py-4 text-xl",
};

interface ControlButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ControlVariant;
  size?: ControlSize;
  icon?: ReactNode;
  active?: boolean;
}

export default function ControlButton({
  variant = "neutral",
  size = "md",
  icon,
  active = false,
  className = "",
  children,
  disabled,
  type = "button",
  ...rest
}: ControlButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex items-center justify-center rounded-xl border-2 font-semibold shadow-sm transition-colors
        ${VARIANTS[variant]} ${SIZES[size]}
        ${active ? "ring-4 ring-primary-300" : ""}
        ${disabled ? "cursor-not-allowed opacity-40" : ""}
        ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}
