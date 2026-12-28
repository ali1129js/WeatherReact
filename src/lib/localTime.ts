/** WX-31: current time in the forecast city and its difference from the viewer's device. */
export interface LocalTime {
  time: string;
  timeZone: string;
  difference: string;
}

function offsetMinutes(now: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);
  const wall = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  const instant = Math.floor(now.getTime() / 1000) * 1000;
  return Math.round((wall - instant) / 60000);
}

export function formatTimeDifference(minutes: number): string {
  if (minutes === 0) return "Same time as you";
  const direction = minutes > 0 ? "ahead of you" : "behind you";
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (m === 0) return `${h} ${h === 1 ? "hour" : "hours"} ${direction}`;
  if (h === 0) return `${m} min ${direction}`;
  return `${h} h ${m} min ${direction}`;
}

/** Returns null when the time zone is not recognised. */
export function localTime(
  now: Date,
  timeZone: string,
  viewerTimeZone: string = Intl.DateTimeFormat().resolvedOptions().timeZone,
): LocalTime | null {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);
    const get = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((p) => p.type === type)?.value ?? "";
    const time = `${get("weekday")}, ${get("day")} ${get("month").slice(0, 3)}, ${get("hour")}:${get("minute")}`;
    const difference = formatTimeDifference(
      offsetMinutes(now, timeZone) - offsetMinutes(now, viewerTimeZone),
    );
    return { time, timeZone, difference };
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}
