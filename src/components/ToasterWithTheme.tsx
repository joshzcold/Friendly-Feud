import { getThemeMode } from "@/lib/themes";
import { useTheme } from "next-themes";
import { Toaster } from "sonner";

function ToasterWithTheme({ ...props }) {
  const { theme } = useTheme();

  const sonnerTheme = getThemeMode(theme);

  return <Toaster theme={sonnerTheme} richColors {...props} />;
}

export default ToasterWithTheme;
