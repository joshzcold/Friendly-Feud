import { useEffect, useState } from "react";
import { Trans, useTranslation } from "react-i18next";

interface HostBuzzerHelpProps {
  room: string;
  hostPassword: string;
  passwordId?: string;
}

const bold = { b: <span className="font-bold" /> };

export default function HostBuzzerHelp({ room, hostPassword, passwordId }: HostBuzzerHelpProps) {
  const { t } = useTranslation();
  const [site, setSite] = useState("");

  useEffect(() => {
    setSite(window.location.host);
  }, []);

  return (
    <div className="flex flex-col gap-2 text-sm text-foreground">
      <p>{t("Want one shared buzzer screen instead of phones? On a tablet or laptop:")}</p>
      <ol className="ml-5 flex list-decimal flex-col gap-1">
        <li>
          <Trans
            i18nKey="Go to <b>{{site}}</b>, type room code <b>{{room}}</b> and any name, then press Play."
            values={{ site: site || t("this website"), room }}
            components={bold}
          />
        </li>
        <li>
          <Trans i18nKey="Press <b>Host Buzzers</b> instead of picking a team." components={bold} />
        </li>
        <li>
          {t("Type the host password")}{" "}
          <span id={passwordId} className="rounded-lg bg-secondary-500 px-2 py-0.5 font-mono text-base font-bold">
            {hostPassword}
          </span>
        </li>
        <li>{t("Each team taps their side of the screen, or presses J or K on a keyboard, to buzz.")}</li>
      </ol>
    </div>
  );
}
