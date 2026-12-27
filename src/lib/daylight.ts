/**
 * WX-28: minutes of daylight between two local ISO date-times from Open-Meteo
 * (for example "2026-10-29T06:58"). The strings carry no zone, so they are read
 * as wall-clock times with Date.UTC and the clock change on a DST day does not
 * shift the result. Returns null when either value is missing or unreadable, or
 * when the result is not positive.
 */
export function daylightMinutes(
  sunrise: string | null | undefined,
  sunset: string | null | undefined,
): number | null {
  if (!sunrise || !sunset) return null;
  const from = wallClockMinutes(sunrise);
  const to = wallClockMinutes(sunset);
  if (from === null || to === null) return null;
  const diff = to - from;
  return diff > 0 ? diff : null;
}

/** Formats daylight minutes as "{h} h {mm} min", for example "9 h 57 min". */
export function formatDaylight(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h + " h " + String(m).padStart(2, "0") + " min";
}

function wallClockMinutes(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number) as [number, number, number, number, number, number];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  return Date.UTC(y, mo - 1, d, h, mi) / 60000;
}
