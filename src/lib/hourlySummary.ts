import type { Forecast, HourlyForecast } from "../api/schemas";
import { hourLabel, hoursForDay } from "./format";
import { convertTemp, type Units } from "./units";

export interface HourExtreme {
  /** Local time label, e.g. "14:00". */
  time: string;
  /** Temperature in the chosen unit, rounded like formatTemp. */
  temp: number;
}

export interface HourlySummary {
  hours: number;
  warmest: HourExtreme;
  coldest: HourExtreme;
  /** Hour with the highest rain chance, or null when no hour has a chance. */
  rainiest: { time: string; chance: number } | null;
}

function whole(n: number): number {
  const r = Math.round(n);
  return r === 0 ? 0 : r;
}

/**
 * WX-21: summary of the hours shown in the hourly strip for the selected day
 * (hoursForDay, so today only counts the upcoming hours). On a tie, the earlier hour wins.
 * Returns null when there are no hours.
 */
export function summarizeHours(
  hours: readonly HourlyForecast[],
  units: Units,
): HourlySummary | null {
  const first = hours[0];
  if (!first) return null;
  let warmest = first;
  let coldest = first;
  let rainiest: HourlyForecast | null = null;
  for (const h of hours) {
    if (h.temperatureC > warmest.temperatureC) warmest = h;
    if (h.temperatureC < coldest.temperatureC) coldest = h;
    if (
      h.precipitationChance !== null &&
      (rainiest === null || h.precipitationChance > (rainiest.precipitationChance ?? -1))
    ) {
      rainiest = h;
    }
  }
  const extreme = (h: HourlyForecast): HourExtreme => ({
    time: hourLabel(h.time),
    temp: whole(convertTemp(h.temperatureC, units)),
  });
  return {
    hours: hours.length,
    warmest: extreme(warmest),
    coldest: extreme(coldest),
    rainiest:
      rainiest && rainiest.precipitationChance !== null
        ? { time: hourLabel(rainiest.time), chance: Math.round(rainiest.precipitationChance) }
        : null,
  };
}

/** Summary for the selected day, using the same hours as the strip. */
export function hourlySummaryForDay(
  forecast: Forecast,
  date: string,
  units: Units,
): HourlySummary | null {
  return summarizeHours(hoursForDay(forecast, date), units);
}
