import { getThemeMode } from "@/lib/themes";
import { useTheme } from "next-themes";
import { Toaster } from "sonner";

function ToasterWithTheme({ ...props }) {
  const { theme, forcedTheme } = useTheme();

  const sonnerTheme = getThemeMode(forcedTheme ?? theme);

  return <Toaster theme={sonnerTheme} richColors {...props} />;
}

export default ToasterWithTheme;
