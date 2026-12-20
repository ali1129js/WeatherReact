import type { Forecast, HourlyForecast, Place } from "../api/schemas";

export function placeLabel(p: Pick<Place, "name" | "admin1" | "country">): string {
  return [p.name, p.admin1, p.country].filter((s): s is string => Boolean(s)).join(", ");
}

/** "2026-10-29" as a local calendar date. Going through Date.parse would shift it by the UTC offset. */
export function parseDay(iso: string): Date {
  const [y = 1970, m = 1, d = 1] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function dayLabel(iso: string): { weekday: string; date: string } {
  const d = parseDay(iso);
  return {
    weekday: new Intl.DateTimeFormat("en-GB", { weekday: "short" }).format(d),
    date: new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(d),
  };
}

/** Extracts "HH:MM" from an Open-Meteo local ISO timestamp like "2026-10-29T14:00". */
export function hourLabel(isoDateTime: string): string {
  const match = /T(\d{2}:\d{2})/.exec(isoDateTime);
  return match?.[1] ?? isoDateTime;
}

/**
 * Returns the hourly entries for the selected date.
 * For today, shows the upcoming hours starting from the current hour (falling back to all of today's
 * hours if none remain late at night).
 */
export function hoursForDay(forecast: Forecast, date: string): HourlyForecast[] {
  const forDate = forecast.hourly.filter((h) => h.time.startsWith(date));
  const today = forecast.days[0]?.date;
  if (date !== today) return forDate;
  const currentHourPrefix = forecast.current.time.slice(0, 13);
  const upcoming = forDate.filter((h) => h.time.slice(0, 13) >= currentHourPrefix);
  return upcoming.length > 0 ? upcoming : forDate;
}
