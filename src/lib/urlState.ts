import type { Units } from "./units";

export interface WeatherUrlState {
  city: string | null;
  unit: Units | null;
  /** Open-Meteo place id from the link, or null when missing or invalid. */
  id: number | null;
  /** Rounded coordinates from the link; both are null unless both are valid. */
  lat: number | null;
  lon: number | null;
}

/** The place a link or the current selection points at. */
export interface UrlPlace {
  id: number;
  latitude: number;
  longitude: number;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

function parseId(raw: string | null): number | null {
  if (raw === null || !/^\d+$/.test(raw.trim())) return null;
  const n = Number(raw.trim());
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function parseCoord(raw: string | null, limit: number): number | null {
  if (raw === null || raw.trim() === "") return null;
  const n = Number(raw.trim());
  return Number.isFinite(n) && Math.abs(n) <= limit ? n : null;
}

/** Parses ?city=, ?unit=, ?id=, ?lat= and ?lon= from a URL search string. */
export function parseUrlState(search: string): WeatherUrlState {
  const params = new URLSearchParams(search);
  const id = parseId(params.get("id"));
  const lat = parseCoord(params.get("lat"), 90);
  const lon = parseCoord(params.get("lon"), 180);
  const coordsOk = lat !== null && lon !== null;
  const rawCity = params.get("city")?.trim() ?? "";
  const city = rawCity.length > 0 ? rawCity : null;

  const rawUnit = params.get("unit")?.trim().toLowerCase() ?? "";
  let unit: Units | null = null;
  if (rawUnit === "metric" || rawUnit === "c") {
    unit = "metric";
  } else if (rawUnit === "imperial" || rawUnit === "f") {
    unit = "imperial";
  }

  return { city, unit, id, lat: coordsOk ? lat : null, lon: coordsOk ? lon : null };
}

/** Serializes city and unit into a query string, preserving unrelated params. */
export function serializeUrlState(
  state: { city?: string | null; unit?: Units | null; place?: UrlPlace | null },
  currentSearch = "",
): string {
  const params = new URLSearchParams(currentSearch);
  const city = state.city?.trim() ?? "";
  if (city.length > 0) {
    params.set("city", city);
  } else {
    params.delete("city");
  }

  if (state.unit === "metric" || state.unit === "imperial") {
    params.set("unit", state.unit);
  } else {
    params.delete("unit");
  }

  // WX-33: a searched place also stores its id and rounded coordinates.
  // place undefined keeps whatever the link already has; null removes it.
  if (state.place === null || city.length === 0) {
    params.delete("id");
    params.delete("lat");
    params.delete("lon");
  } else if (state.place !== undefined) {
    params.set("id", String(state.place.id));
    params.set("lat", String(round2(state.place.latitude)));
    params.set("lon", String(round2(state.place.longitude)));
  }

  const qs = params.toString();
  return qs.length > 0 ? `?${qs}` : "";
}

/** Updates the browser URL in-place with history.replaceState. */
export function syncUrlState(state: {
  city?: string | null;
  unit?: Units | null;
  place?: UrlPlace | null;
}): void {
  if (typeof window === "undefined") return;
  const nextSearch = serializeUrlState(state, window.location.search);
  if (nextSearch === window.location.search) return;
  const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
  window.history.replaceState(window.history.state, "", nextUrl);
}
