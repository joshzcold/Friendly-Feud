export interface ThemeOption {
  key: string;
  title: string;
  /** Light or dark, for components such as toasts that only know those two modes. */
  mode: "light" | "dark";
  /** Preview colors: the theme's background and its primary 700 to 500 board gradient. */
  swatch: { background: string; from: string; to: string };
  description?: string;
}

// Keep the swatches in step with the theme colors in tailwind.config.js.
export const THEMES: ThemeOption[] = [
  {
    key: "default",
    title: "default",
    mode: "light",
    swatch: { background: "#FFFFFF", from: "#1D4ED8", to: "#6366F1" },
  },
  {
    key: "darkTheme",
    title: "dark theme",
    mode: "dark",
    swatch: { background: "#18181B", from: "#1E40AF", to: "#1D4ED8" },
  },
  {
    key: "slate",
    title: "slate",
    mode: "dark",
    swatch: { background: "#18181B", from: "#292524", to: "#44403C" },
  },
  {
    key: "educational",
    title: "classroom",
    mode: "light",
    swatch: { background: "#FFFDF5", from: "#0F766E", to: "#14B8A6" },
  },
  {
    key: "chalkboard",
    title: "chalkboard",
    mode: "dark",
    swatch: { background: "#16241C", from: "#1E4D36", to: "#2E6B4D" },
  },
  {
    key: "sunshine",
    title: "sunshine",
    mode: "light",
    swatch: { background: "#FFF8E7", from: "#C2410C", to: "#F97316" },
  },
  {
    key: "ocean",
    title: "ocean",
    mode: "dark",
    swatch: { background: "#0B1E33", from: "#0E7490", to: "#06B6D4" },
  },
  {
    key: "galaxy",
    title: "galaxy",
    mode: "dark",
    swatch: { background: "#120B24", from: "#6D28D9", to: "#8B5CF6" },
  },
  {
    key: "red",
    title: "crimson",
    mode: "dark",
    swatch: { background: "#140A0B", from: "#B91C1C", to: "#DC2626" },
  },
  {
    key: "chromaKey",
    title: "green screen",
    mode: "light",
    swatch: { background: "#00FF00", from: "#1D4ED8", to: "#6366F1" },
    description: "Only the game window background turns green, for green screen video.",
  },
];

export const THEME_KEYS = THEMES.map((theme) => theme.key);

export function getThemeMode(key: string | undefined): "light" | "dark" {
  return THEMES.find((theme) => theme.key === key)?.mode ?? "light";
}
