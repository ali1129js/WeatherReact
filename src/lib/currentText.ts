import type { Forecast, Place } from "../api/schemas";
import { hourLabel, placeLabel } from "./format";
import { formatTemp, tempUnitLabel, type Units } from "./units";
import { describeWeather } from "./weatherCodes";

export function formatCurrentConditionsText(
  place: Place,
  forecast: Forecast,
  units: Units,
): string {
  const { current } = forecast;
  const today = forecast.days[0];
  const condition = describeWeather(current.weatherCode).label;
  const temp = `${formatTemp(current.temperatureC, units).replace("°", "")}${tempUnitLabel(units)}`;

  const lines: string[] = [`${placeLabel(place)} — ${temp}, ${condition}`];

  if (today && today.precipitationChance !== null) {
    lines.push(`Rain chance: ${Math.round(today.precipitationChance)}%`);
  }
  if (today?.sunrise) {
    lines.push(`Sunrise: ${hourLabel(today.sunrise)}`);
  }
  if (today?.sunset) {
    lines.push(`Sunset: ${hourLabel(today.sunset)}`);
  }

  return lines.join("\n");
}

export async function copyCurrentConditionsText(text: string): Promise<boolean> {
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
