import type { DayForecast } from "../api/schemas";
import { convertTemp, tempUnitLabel, type Units } from "./units";
import { describeWeather } from "./weatherCodes";

const FORMULA_PREFIX = /^[=+@\t\r]/;
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

/** RFC-4180 CSV cell escaping with spreadsheet formula neutralization. */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const needsNeutralize =
    FORMULA_PREFIX.test(raw) || (raw.startsWith("-") && !PLAIN_NUMBER.test(raw));
  const safe = needsNeutralize ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function roundTemp(c: number, units: Units): number {
  const r = Math.round(convertTemp(c, units));
  return r === 0 ? 0 : r;
}

/** Pure CSV serializer for daily forecast rows respecting °C/°F units. */
export function forecastToCsv(days: DayForecast[], units: Units): string {
  const unit = tempUnitLabel(units);
  const header = ["Date", "Condition", `High (${unit})`, `Low (${unit})`, "Rain Chance (%)"];
  const rows = days.map((d) => [
    escapeCsvCell(d.date),
    escapeCsvCell(describeWeather(d.weatherCode).label),
    escapeCsvCell(roundTemp(d.maxC, units)),
    escapeCsvCell(roundTemp(d.minC, units)),
    escapeCsvCell(d.precipitationChance === null ? "" : Math.round(d.precipitationChance)),
  ]);
  return [header.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join("\r\n");
}

/** Triggers a browser CSV download for the daily forecast. */
export function downloadForecastCsv(
  days: DayForecast[],
  units: Units,
  filename = "forecast.csv",
): void {
  const csv = forecastToCsv(days, units);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
