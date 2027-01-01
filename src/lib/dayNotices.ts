import type { DayForecast } from "../api/schemas";
import data from "../data/day-notices.json";
import { formatTemp, formatWind, tempUnitLabel, type Units } from "./units";

export interface DayNotice {
  id: "frost" | "gust" | "uv";
  label: string;
  message: string;
}

function available(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function formatGust(day: DayForecast, units: Units): string {
  return available(day.windGustMaxKmh) && day.windGustMaxKmh >= 0
    ? formatWind(day.windGustMaxKmh, units)
    : data.unavailable;
}

function uvValue(uv: number): string {
  return String(Math.round(uv * 10) / 10);
}

export function formatUv(day: DayForecast): string {
  const uv = day.uvIndexMax;
  if (!available(uv) || uv < 0) return data.unavailable;
  const category = data.uvCategories.find((c) => uv >= c.min);
  return uvValue(uv) + (category ? " (" + category.label + ")" : "");
}

export function dayNotices(day: DayForecast, units: Units): DayNotice[] {
  const notices: DayNotice[] = [];
  if (available(day.minC) && day.minC <= data.frost.maxC) {
    notices.push({
      id: "frost",
      label: data.frost.label,
      message: data.frost.message.replace(
        "{value}",
        formatTemp(day.minC, units) + tempUnitLabel(units).slice(1),
      ),
    });
  }
  if (available(day.windGustMaxKmh) && day.windGustMaxKmh >= data.gust.minKmh) {
    notices.push({
      id: "gust",
      label: data.gust.label,
      message: data.gust.message.replace("{value}", formatGust(day, units)),
    });
  }
  if (available(day.uvIndexMax) && day.uvIndexMax >= data.uv.min) {
    notices.push({
      id: "uv",
      label: data.uv.label,
      message: data.uv.message.replace("{value}", formatUv(day)),
    });
  }
  return notices;
}
