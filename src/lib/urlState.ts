import type { Units } from "./units";

export interface WeatherUrlState {
  city: string | null;
  unit: Units | null;
}

/** Parses ?city= and ?unit= from a URL search string. */
export function parseUrlState(search: string): WeatherUrlState {
  const params = new URLSearchParams(search);
  const rawCity = params.get("city")?.trim() ?? "";
  const city = rawCity.length > 0 ? rawCity : null;

  const rawUnit = params.get("unit")?.trim().toLowerCase() ?? "";
  let unit: Units | null = null;
  if (rawUnit === "metric" || rawUnit === "c") {
    unit = "metric";
  } else if (rawUnit === "imperial" || rawUnit === "f") {
    unit = "imperial";
  }

  return { city, unit };
}

/** Serializes city and unit into a query string, preserving unrelated params. */
export function serializeUrlState(
  state: { city?: string | null; unit?: Units | null },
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

  const qs = params.toString();
  return qs.length > 0 ? `?${qs}` : "";
}

/** Updates the browser URL in-place with history.replaceState. */
export function syncUrlState(state: { city?: string | null; unit?: Units | null }): void {
  if (typeof window === "undefined") return;
  const nextSearch = serializeUrlState(state, window.location.search);
  if (nextSearch === window.location.search) return;
  const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
  window.history.replaceState(window.history.state, "", nextUrl);
}
