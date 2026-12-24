import type { HourlyForecast } from "../api/schemas";
import { escapeMarkdownCell } from "./forecastMarkdown";
import { dayLabel, hourLabel } from "./format";
import { convertTemp, tempUnitLabel, type Units } from "./units";
import { describeWeather } from "./weatherCodes";

export interface HourlyMarkdownOptions {
  /** City the forecast is for, named in the heading. */
  cityName?: string | undefined;
  /** The selected day (YYYY-MM-DD). */
  date: string;
  /** True when the selected day is today, so the heading says "Today". */
  isToday: boolean;
  units: Units;
}

function roundTemp(c: number, units: Units): number {
  const r = Math.round(convertTemp(c, units));
  return r === 0 ? 0 : r;
}

/** Day label used in the heading: "Today", or e.g. "Fri 30 Oct". */
export function hourlyDayLabel(date: string, isToday: boolean): string {
  if (isToday) return "Today";
  const { weekday, date: day } = dayLabel(date);
  return `${weekday} ${day}`;
}

/**
 * WX-25: pure Markdown serializer for the hours shown in the hourly strip for the selected day
 * (the caller passes hoursForDay(...), so today only counts the upcoming hours).
 * Respects °C/°F. The heading names the city (when known) and the day.
 */
export function hourlyToMarkdown(
  hours: readonly HourlyForecast[],
  { cityName, date, isToday, units }: HourlyMarkdownOptions,
): string {
  const unit = tempUnitLabel(units);
  const cleanCity = cityName?.trim();
  const day = hourlyDayLabel(date, isToday);
  const title = cleanCity
    ? `# Hourly forecast - ${escapeMarkdownCell(cleanCity)} - ${day}`
    : `# Hourly forecast - ${day}`;
  const lines: string[] = [
    title,
    "",
    `| Time | Condition | Temperature (${unit}) | Rain chance |`,
    "| --- | --- | ---: | ---: |",
  ];
  for (const h of hours) {
    const time = escapeMarkdownCell(hourLabel(h.time));
    const cond = escapeMarkdownCell(describeWeather(h.weatherCode).label);
    const temp = roundTemp(h.temperatureC, units);
    const rain = h.precipitationChance === null ? "-" : `${Math.round(h.precipitationChance)}%`;
    lines.push(`| ${time} | ${cond} | ${temp} | ${rain} |`);
  }
  return `${lines.join("\n")}\n`;
}

/**
 * WX-26: file name for the hourly Markdown download, e.g. hourly-new-york-2026-10-30.md.
 * The city is trimmed, lower-cased and spaces become dashes; without a city it is hourly-YYYY-MM-DD.md.
 */
export function hourlyMarkdownFilename(cityName: string | undefined, date: string): string {
  const slug = (cityName ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[\\/:*?"<>|]/g, "");
  return slug ? `hourly-${slug}-${date}.md` : `hourly-${date}.md`;
}

/** WX-26: saves the given hourly Markdown text as a .md file. */
export function downloadHourlyMarkdown(markdown: string, filename: string): void {
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
