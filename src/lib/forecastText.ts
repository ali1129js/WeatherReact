import type { Forecast, Place } from "../api/schemas";
import { placeLabel } from "./format";
import { formatTemp, formatWind, tempUnitLabel } from "./units";
import type { Units } from "./units";
import { describeWeather } from "./weatherCodes";

/** Format current weather and the selected (or first) forecast day as plain text. */
export function formatForecastText(
  place: Place,
  forecast: Forecast,
  units: Units,
  selectedDate?: string,
): string {
  const { current } = forecast;
  const unitLabel = tempUnitLabel(units);
  const currentCond = describeWeather(current.weatherCode).label;
  const day =
    (selectedDate ? forecast.days.find((d) => d.date === selectedDate) : undefined) ??
    forecast.days[0];

  const lines = [
    `Weather for ${placeLabel(place)}`,
    `Current: ${formatTemp(current.temperatureC, units)}${unitLabel.slice(1)} (${currentCond}), feels like ${formatTemp(current.feelsLikeC, units)}${unitLabel.slice(1)}, humidity ${Math.round(current.humidity)}%, wind ${formatWind(current.windKmh, units)}`,
  ];

  if (day) {
    const dayCond = describeWeather(day.weatherCode).label;
    const parts = [
      `${day.date}: ${dayCond}`,
      `High ${formatTemp(day.maxC, units)}${unitLabel.slice(1)} / Low ${formatTemp(day.minC, units)}${unitLabel.slice(1)}`,
    ];
    if (day.precipitationChance !== null) {
      parts.push(`precip ${Math.round(day.precipitationChance)}%`);
    }
    lines.push(parts.join(", "));
  }

  return lines.join("\n");
}

/** Copy plain text via the async Clipboard API. */
export async function copyForecastText(text: string): Promise<boolean> {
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
