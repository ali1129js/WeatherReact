import type { DayForecast } from "../api/schemas";
import { convertTemp, type Units } from "./units";

/** A day counts as rainy when it has measurable precipitation, or (if no amount is known) a rain chance of 50% or more. */
export const RAINY_CHANCE_PERCENT = 50;

export interface WeekSummary {
  days: number;
  /** Lowest daily low, converted to the chosen unit and rounded like formatTemp. */
  min: number;
  /** Highest daily high, converted to the chosen unit and rounded like formatTemp. */
  max: number;
  /** Mean of the daily (high + low) / 2 values, in the chosen unit. */
  average: number;
  rainyDays: number;
}

function whole(n: number): number {
  const r = Math.round(n);
  return r === 0 ? 0 : r;
}

export function isRainyDay(
  day: Pick<DayForecast, "precipitationMm" | "precipitationChance">,
): boolean {
  if (day.precipitationMm !== null) return day.precipitationMm > 0;
  return day.precipitationChance !== null && day.precipitationChance >= RAINY_CHANCE_PERCENT;
}

/** Summary of the forecast days shown in the list. Returns null when there are no days. */
export function summarizeWeek(days: readonly DayForecast[], units: Units): WeekSummary | null {
  if (days.length === 0) return null;
  const minC = Math.min(...days.map((d) => d.minC));
  const maxC = Math.max(...days.map((d) => d.maxC));
  const meanC = days.reduce((sum, d) => sum + (d.maxC + d.minC) / 2, 0) / days.length;
  return {
    days: days.length,
    min: whole(convertTemp(minC, units)),
    max: whole(convertTemp(maxC, units)),
    average: whole(convertTemp(meanC, units)),
    rainyDays: days.filter(isRainyDay).length,
  };
}
