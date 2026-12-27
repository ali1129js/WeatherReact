import type { HourlyForecast } from "../api/schemas";
import { hourLabel } from "./format";
import { RAINY_CHANCE_PERCENT } from "./weekSummary";

export interface RainWindow {
  start: string;
  end: string;
}

function minutesOf(time: string): number {
  const [h = 0, m = 0] = hourLabel(time).split(":").map(Number);
  return h * 60 + m;
}

function label(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
}

/** WX-29: consecutive hours of one day whose displayed rain chance is at least 50%. */
export function rainWindows(hours: readonly HourlyForecast[]): RainWindow[] {
  const windows: RainWindow[] = [];
  let open: { window: RainWindow; date: string; endMin: number } | null = null;
  for (const h of hours) {
    const chance = h.precipitationChance;
    if (chance === null || Math.round(chance) < RAINY_CHANCE_PERCENT) {
      open = null;
      continue;
    }
    const start = minutesOf(h.time);
    const end = Math.min(24 * 60, start + 60);
    const date = h.time.slice(0, 10);
    if (open && open.date === date && open.endMin === start) {
      open.window.end = label(end);
      open.endMin = end;
    } else {
      const window = { start: hourLabel(h.time), end: label(end) };
      windows.push(window);
      open = { window, date, endMin: end };
    }
  }
  return windows;
}

export function rainWindowsText(hours: readonly HourlyForecast[]): string {
  const missing = hours.filter((h) => h.precipitationChance === null).length;
  if (missing === hours.length) return "No hourly rain data.";
  const windows = rainWindows(hours);
  const threshold = RAINY_CHANCE_PERCENT + "%";
  const text =
    windows.length > 0
      ? "Likely rain (" +
        threshold +
        " or more): " +
        windows.map((w) => w.start + " to " + w.end).join(", ")
      : "No hours with a rain chance of " + threshold + " or more.";
  return missing > 0 ? text + " Some hours have no rain data." : text;
}
