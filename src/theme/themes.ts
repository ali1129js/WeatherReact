import type { MotionName, ThemeName } from "../lib/storage";

export const GLOSS = {
  cobalt: "#255CEB",
  cobaltShine: "#2F6BFF",
  cobaltDeep: "#1D4ED8",
  onCobalt: "#FFFFFF",
  pewter: "#7A8394",
  onPewter: "#111111",
  jade: "#00B386",
  onJade: "#111111",
  garnet: "#D42D47",
  onGarnet: "#FFFFFF",
  saffron: "#FFB000",
  onSaffron: "#111111",
  lagoon: "#00C2D1",
  onLagoon: "#111111",
} as const;

export interface ThemeTokens {
  bg: string;
  surface: string;
  surface2: string;
  text: string;
  textMuted: string;
  border: string;
  accent: string;
  onAccent: string;
  icon: string;
  focus: string;
  danger: string;
}

export const THEME_LABELS: Readonly<Record<ThemeName, string>> = {
  khaki: "Khaki",
  graphite: "Graphite",
  midnight: "Midnight",
};

/** Single source of truth for Gloss colours: applied as CSS variables, and checked by contrast tests. */
export const THEMES: Readonly<Record<ThemeName, ThemeTokens>> = {
  khaki: {
    bg: "#D8CDAE",
    surface: "#EBE4D0",
    surface2: "#E4DCC0",
    text: "#2A2418",
    textMuted: "#554C3E",
    border: "#6F6550",
    accent: GLOSS.cobalt,
    onAccent: GLOSS.onCobalt,
    icon: "#214BB3",
    focus: "#214BB3",
    danger: "#9F2235",
  },
  graphite: {
    bg: "#1E2329",
    surface: "#2A313A",
    surface2: "#242B33",
    text: "#E8ECF1",
    textMuted: "#A7B0BC",
    border: "#707A8A",
    accent: GLOSS.cobalt,
    onAccent: GLOSS.onCobalt,
    icon: "#8DAEFF",
    focus: "#8DAEFF",
    danger: "#F29CA8",
  },
  midnight: {
    bg: "#1B1428",
    surface: "#2A2238",
    surface2: "#241C32",
    text: "#EDE7F6",
    textMuted: "#C9C2D6",
    border: "#7A7288",
    accent: GLOSS.cobalt,
    onAccent: GLOSS.onCobalt,
    icon: "#8DAEFF",
    focus: "#8DAEFF",
    danger: "#F29CA8",
  },
};

export function applyTheme(name: ThemeName, root: HTMLElement = document.documentElement): void {
  root.dataset.theme = name;
  const tokens = THEMES[name];
  for (const [key, value] of Object.entries(tokens)) {
    root.style.setProperty(`--${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, value);
  }
  root.style.colorScheme = name === "khaki" ? "light" : "dark";
}

/** First visit: honour the operating system (dark -> Graphite, otherwise Khaki). */
export function preferredTheme(
  match: (q: string) => { matches: boolean } = (q) => window.matchMedia(q),
): ThemeName {
  if (match("(prefers-color-scheme: dark)").matches) return "graphite";
  return "khaki";
}

export function prefersReducedMotion(
  match: (q: string) => { matches: boolean } = (q) => window.matchMedia(q),
): boolean {
  return match("(prefers-reduced-motion: reduce)").matches;
}

export function applyMotion(
  motion: MotionName,
  root: HTMLElement = document.documentElement,
  reduced: boolean = prefersReducedMotion(),
): void {
  root.dataset.motion = reduced ? "static" : motion;
}

/* WCAG 2.x relative luminance and contrast ratio. */
function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
