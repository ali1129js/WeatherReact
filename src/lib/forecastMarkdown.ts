import type { DayForecast } from "../api/schemas";
import { dayLabel } from "./format";
import { convertTemp, tempUnitLabel, type Units } from "./units";
import { describeWeather } from "./weatherCodes";

/** Escapes characters that would break a Markdown table cell. */
export function escapeMarkdownCell(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function roundTemp(c: number, units: Units): number {
  const r = Math.round(convertTemp(c, units));
  return r === 0 ? 0 : r;
}

/** Pure Markdown serializer for daily forecast rows respecting °C/°F units. */
export function forecastToMarkdown(days: DayForecast[], units: Units, cityName?: string): string {
  const unit = tempUnitLabel(units);
  const cleanCity = cityName?.trim();
  const title = cleanCity ? `# Forecast — ${escapeMarkdownCell(cleanCity)}` : "# Forecast";
  const lines: string[] = [
    title,
    "",
    `| Date | Condition | High (${unit}) | Low (${unit}) | Rain Chance (%) |`,
    "| --- | --- | ---: | ---: | ---: |",
  ];
  for (const d of days) {
    const label = dayLabel(d.date);
    const dateCell = escapeMarkdownCell(`${label.weekday} ${label.date} (${d.date})`);
    const condCell = escapeMarkdownCell(describeWeather(d.weatherCode).label);
    const high = roundTemp(d.maxC, units);
    const low = roundTemp(d.minC, units);
    const rain = d.precipitationChance === null ? "—" : `${Math.round(d.precipitationChance)}%`;
    lines.push(`| ${dateCell} | ${condCell} | ${high} | ${low} | ${rain} |`);
  }
  return `${lines.join("\n")}\n`;
}

/** Triggers a browser Markdown (.md) download for the daily forecast. */
export function downloadForecastMarkdown(
  days: DayForecast[],
  units: Units,
  cityName?: string,
  filename = "forecast.md",
): void {
  const md = forecastToMarkdown(days, units, cityName);
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**WX-24: copies the forecast Markdown to the clipboard. Returns false if the clipboard is unavailable or refuses.*/
export async function copyForecastMarkdown(text: string): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
    return false;
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
