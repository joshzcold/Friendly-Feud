import { useTranslation } from "react-i18next";

export default function BetaBadge({ className = "" }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      className={`inline-block rounded-full bg-warning-500 px-3 py-0.5 text-base font-bold text-black shadow-md ${className}`}
      data-beta
    >
      {t("Beta")}
    </span>
  );
}
