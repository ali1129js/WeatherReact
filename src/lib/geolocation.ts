import type { Place } from "../api/schemas";

/**
 * "Use my location": asks the browser for coordinates and turns them into a Place the forecast can use.
 *
 * Open-Meteo has no reverse-geocoding endpoint, so there is no city name to show. The label is
 * "Your location" plus the rounded coordinates. Coordinates are rounded to 2 decimals (about 1 km)
 * before they are shown or sent to the forecast API, and the location is never saved to recent cities.
 */
export const LOCATION_PLACE_ID = -1;
export const LOCATION_NAME = "Your location";
export const LOCATE_TIMEOUT_MS = 10_000;

export type LocateErrorKind = "unsupported" | "denied" | "unavailable" | "timeout";

export class LocateError extends Error {
  readonly kind: LocateErrorKind;

  constructor(kind: LocateErrorKind) {
    super(locateMessage(kind));
    this.name = "LocateError";
    this.kind = kind;
  }
}

export function locateMessage(kind: LocateErrorKind): string {
  switch (kind) {
    case "unsupported":
      return "This browser cannot share your location. Search for a city instead.";
    case "denied":
      return "Location access is blocked. Search for a city instead, or allow location for this site in your browser settings.";
    case "unavailable":
      return "Your location could not be found right now. Search for a city instead.";
    case "timeout":
      return "Finding your location took too long. Try again or search for a city.";
  }
}

export const roundCoord = (n: number): number => Math.round(n * 100) / 100;

export function formatCoords(latitude: number, longitude: number): string {
  const lat = `${Math.abs(latitude).toFixed(2)}° ${latitude < 0 ? "S" : "N"}`;
  const lon = `${Math.abs(longitude).toFixed(2)}° ${longitude < 0 ? "W" : "E"}`;
  return `${lat}, ${lon}`;
}

export function locationPlace(latitude: number, longitude: number): Place {
  const lat = roundCoord(latitude);
  const lon = roundCoord(longitude);
  return {
    id: LOCATION_PLACE_ID,
    name: LOCATION_NAME,
    latitude: lat,
    longitude: lon,
    country: null,
    admin1: formatCoords(lat, lon),
  };
}

/** GeolocationPositionError codes; jsdom and some browsers do not expose the constants. */
const PERMISSION_DENIED = 1;
const TIMEOUT = 3;

export function locate(
  geo: Geolocation | undefined = typeof navigator === "undefined"
    ? undefined
    : navigator.geolocation,
  timeoutMs = LOCATE_TIMEOUT_MS,
): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (!geo || typeof geo.getCurrentPosition !== "function") {
      reject(new LocateError("unsupported"));
      return;
    }
    geo.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
          reject(new LocateError("unavailable"));
          return;
        }
        resolve(locationPlace(latitude, longitude));
      },
      (err) =>
        reject(
          new LocateError(
            err.code === PERMISSION_DENIED
              ? "denied"
              : err.code === TIMEOUT
                ? "timeout"
                : "unavailable",
          ),
        ),
      { enableHighAccuracy: false, maximumAge: 10 * 60_000, timeout: timeoutMs },
    );
  });
}
