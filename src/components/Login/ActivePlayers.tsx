import { Users } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

export default function ActivePlayers() {
  const { t } = useTranslation();
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let mounted = true;

    async function fetchCount() {
      let nextCount: number | null = null;
      try {
        const response = await fetch("/api/active-players");
        if (response.ok) {
          nextCount = ((await response.json()) as { activePlayers: number }).activePlayers;
        }
      } catch {
        // Backend unreachable, hide the count
      }
      if (mounted) {
        setCount(nextCount);
      }
    }

    void fetchCount();
    const interval = window.setInterval(fetchCount, 30_000);

    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, []);

  if (count === null) {
    return null;
  }

  return (
    <div className="flex items-center gap-2">
      <p id="activePlayers" className="text-sm text-secondary-900">
        <span className="sr-only sm:not-sr-only">{t("active players")}: </span>
        {t("number", { count })}
      </p>
      <Users color="gray" />
    </div>
  );
}
