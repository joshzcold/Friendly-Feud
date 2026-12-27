import { THEME_KEYS } from "@/lib/themes";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import { createContext, useContext, useEffect, useState } from "react";

interface ThemeProviderProps {
  children: React.ReactNode;
}

const ForceThemeContext = createContext<(theme?: string) => void>(() => {});

/** Shows a page in the given theme without changing the theme that this browser remembers. */
export function useForcedTheme(theme?: string) {
  const force = useContext(ForceThemeContext);
  useEffect(() => {
    force(theme || undefined);
    return () => force(undefined);
  }, [force, theme]);
}

const ThemeProvider = ({ children }: ThemeProviderProps) => {
  const [mounted, setMounted] = useState(false);
  const [forced, setForced] = useState<string>();

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="default"
      value={Object.fromEntries(THEME_KEYS.map((key) => [key, key]))}
      themes={THEME_KEYS}
      storageKey="theme"
      forcedTheme={forced}
    >
      <ForceThemeContext value={setForced}>{children}</ForceThemeContext>
    </NextThemesProvider>
  );
};

export default ThemeProvider;
