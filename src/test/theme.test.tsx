import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { createQueryClient } from "../lib/queryClient";
import { KEYS, THEME_NAMES } from "../lib/storage";
import {
  THEMES,
  THEME_LABELS,
  applyMotion,
  applyTheme,
  contrastRatio,
  preferredTheme,
} from "../theme/themes";
import { mockOpenMeteo } from "./fixtures";

const renderApp = () =>
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <App debounceMs={10} />
    </QueryClientProvider>,
  );

describe("contrast maths", () => {
  it("matches the WCAG reference values", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#ffffff")).toBe(1);
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 1);
  });
});

describe.each(THEME_NAMES)("%s gloss theme contrast", (name) => {
  const t = THEMES[name];
  const min = 4.5;

  it("keeps body text readable on the page and on cards", () => {
    expect(contrastRatio(t.text, t.bg)).toBeGreaterThanOrEqual(min);
    expect(contrastRatio(t.text, t.surface)).toBeGreaterThanOrEqual(min);
  });

  it("keeps muted text (labels, dates, hints) readable on the page and on cards", () => {
    expect(contrastRatio(t.textMuted, t.bg)).toBeGreaterThanOrEqual(min);
    expect(contrastRatio(t.textMuted, t.surface)).toBeGreaterThanOrEqual(min);
  });

  it("keeps text on accent fills (selected toggle, hovered option, buttons) readable", () => {
    expect(contrastRatio(t.onAccent, t.accent)).toBeGreaterThanOrEqual(min);
  });

  it("keeps weather icons and the error text readable on cards", () => {
    expect(contrastRatio(t.icon, t.surface)).toBeGreaterThanOrEqual(3); // WCAG 1.4.11 graphics
    expect(contrastRatio(t.danger, t.surface)).toBeGreaterThanOrEqual(min);
    expect(contrastRatio(t.danger, t.bg)).toBeGreaterThanOrEqual(min);
  });

  it("keeps control borders and the focus ring visible against the page and cards (3:1)", () => {
    for (const c of [t.border, t.focus]) {
      expect(contrastRatio(c, t.bg)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(c, t.surface)).toBeGreaterThanOrEqual(3);
    }
  });

  it("applies every token as a CSS variable and sets the root attribute", () => {
    const root = document.createElement("div");
    applyTheme(name, root);
    expect(root.dataset.theme).toBe(name);
    expect(root.style.getPropertyValue("--text")).toBe(t.text);
    expect(root.style.getPropertyValue("--on-accent")).toBe(t.onAccent);
    expect(root.style.getPropertyValue("--text-muted")).toBe(t.textMuted);
    expect(root.style.getPropertyValue("--icon")).toBe(t.icon);
  });
});

describe("theme choice", () => {
  const media = (set: string[]) => (q: string) => ({ matches: set.includes(q) });

  it("has only Khaki, Graphite and Midnight (no High contrast)", () => {
    expect(THEME_NAMES).toEqual(["khaki", "graphite", "midnight"]);
  });

  it("follows the operating system on a first visit: dark -> Graphite, else Khaki", () => {
    expect(preferredTheme(media([]))).toBe("khaki");
    expect(preferredTheme(media(["(prefers-color-scheme: dark)"]))).toBe("graphite");
    expect(
      preferredTheme(media(["(prefers-color-scheme: dark)", "(prefers-contrast: more)"])),
    ).toBe("graphite");
  });

  it("switches theme from the switcher, applies it to the page and remembers it", async () => {
    mockOpenMeteo();
    const user = userEvent.setup();
    const { unmount } = renderApp();
    expect(document.documentElement.dataset.theme).toBe("khaki");
    for (const name of THEME_NAMES) {
      await user.click(screen.getByRole("button", { name: THEME_LABELS[name] }));
      expect(document.documentElement.dataset.theme).toBe(name);
      expect(screen.getByRole("button", { name: THEME_LABELS[name] })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    }
    expect(localStorage.getItem(KEYS.theme)).toBe('"midnight"');
    unmount();
    renderApp();
    expect(document.documentElement.dataset.theme).toBe("midnight");
  });

  it("migrates legacy light/dark themes and ignores removed contrast or invalid themes", () => {
    mockOpenMeteo();
    localStorage.setItem(KEYS.theme, '"dark"');
    const first = renderApp();
    expect(document.documentElement.dataset.theme).toBe("graphite");
    first.unmount();

    localStorage.setItem(KEYS.theme, '"light"');
    const second = renderApp();
    expect(document.documentElement.dataset.theme).toBe("khaki");
    second.unmount();

    localStorage.setItem(KEYS.theme, '"contrast"');
    const third = renderApp();
    expect(document.documentElement.dataset.theme).toBe("khaki");
    third.unmount();

    localStorage.setItem(KEYS.theme, '"neon"');
    renderApp();
    expect(document.documentElement.dataset.theme).toBe("khaki");
  });

  it("includes a no-flash boot script in index.html for theme and motion", () => {
    const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
    expect(html).toContain("weather.v1.theme");
    expect(html).toContain("weather.v1.motion");
    expect(html).toContain("dataset.theme");
    expect(html).toContain("dataset.motion");
  });
});

describe("motion toggle", () => {
  it("defaults to static, toggles animated background, and remembers the choice", async () => {
    mockOpenMeteo();
    const user = userEvent.setup();
    const { unmount } = renderApp();
    const toggle = screen.getByRole("button", { name: "Animated background" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(document.documentElement.dataset.motion).toBe("static");

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.dataset.motion).toBe("animated");
    expect(localStorage.getItem(KEYS.motion)).toBe('"animated"');

    unmount();
    renderApp();
    expect(document.documentElement.dataset.motion).toBe("animated");
    expect(screen.getByRole("button", { name: "Animated background" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("forces static and disables the toggle when prefers-reduced-motion is active", () => {
    mockOpenMeteo();
    localStorage.setItem(KEYS.motion, '"animated"');
    const matchSpy = vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches: query === "(prefers-reduced-motion: reduce)",
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        }) as unknown as MediaQueryList,
    );
    try {
      renderApp();
      const toggle = screen.getByRole("button", {
        name: "Animated background (reduced motion is on)",
      });
      expect(toggle).toBeDisabled();
      expect(toggle).toHaveAttribute("aria-pressed", "false");
      expect(document.documentElement.dataset.motion).toBe("static");

      const root = document.createElement("div");
      applyMotion("animated", root, true);
      expect(root.dataset.motion).toBe("static");
    } finally {
      matchSpy.mockRestore();
    }
  });
});
