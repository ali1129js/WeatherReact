import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import {
  LOCATION_PLACE_ID,
  LocateError,
  formatCoords,
  locate,
  locationPlace,
} from "../lib/geolocation";
import { createQueryClient } from "../lib/queryClient";
import { KEYS } from "../lib/storage";
import { mockOpenMeteo } from "./fixtures";

type Outcome = { coords: [number, number] } | { error: number };

function fakeGeolocation(outcome: Outcome): Geolocation {
  return {
    getCurrentPosition: vi.fn((ok: PositionCallback, fail?: PositionErrorCallback | null) => {
      if ("coords" in outcome) {
        const [latitude, longitude] = outcome.coords;
        ok({ coords: { latitude, longitude } } as GeolocationPosition);
      } else {
        fail?.({ code: outcome.error, message: "" } as GeolocationPositionError);
      }
    }),
    watchPosition: vi.fn(() => 0),
    clearWatch: vi.fn(),
  } as unknown as Geolocation;
}

function setNavigatorGeolocation(geo: Geolocation | undefined) {
  Object.defineProperty(navigator, "geolocation", { value: geo, configurable: true });
}

afterEach(() => {
  setNavigatorGeolocation(undefined);
  vi.unstubAllGlobals();
});

describe("locate()", () => {
  it("resolves to a rounded 'Your location' place", async () => {
    const place = await locate(fakeGeolocation({ coords: [52.520008, 13.404954] }));
    expect(place).toEqual({
      id: LOCATION_PLACE_ID,
      name: "Your location",
      latitude: 52.52,
      longitude: 13.4,
      country: null,
      admin1: "52.52° N, 13.40° E",
    });
  });

  it("maps errors and a missing API to LocateError kinds", async () => {
    await expect(locate(undefined)).rejects.toMatchObject({ kind: "unsupported" });
    await expect(locate(fakeGeolocation({ error: 1 }))).rejects.toMatchObject({ kind: "denied" });
    await expect(locate(fakeGeolocation({ error: 2 }))).rejects.toMatchObject({
      kind: "unavailable",
    });
    await expect(locate(fakeGeolocation({ error: 3 }))).rejects.toMatchObject({ kind: "timeout" });
    await expect(locate(fakeGeolocation({ error: 1 }))).rejects.toBeInstanceOf(LocateError);
  });

  it("formats southern and western coordinates", () => {
    expect(formatCoords(-33.8688, -70.6693)).toBe("33.87° S, 70.67° W");
    expect(locationPlace(-33.8688, 151.2093).admin1).toBe("33.87° S, 151.21° E");
  });
});

describe("Use my location button", () => {
  function renderApp() {
    return render(
      <QueryClientProvider client={createQueryClient(false)}>
        <App debounceMs={60} />
      </QueryClientProvider>,
    );
  }
  const button = () => screen.getByRole("button", { name: "Use my location" });
  const searchBox = () => screen.getByRole("combobox", { name: "Search for a city" });

  it("allow: loads the forecast for the rounded coordinates and does not save them as a recent city", async () => {
    const fetchMock = mockOpenMeteo();
    setNavigatorGeolocation(fakeGeolocation({ coords: [48.137154, 11.576124] }));
    const user = userEvent.setup();
    renderApp();

    await user.click(button());
    const heading = await screen.findByRole("heading", {
      level: 2,
      name: "Your location, 48.14° N, 11.58° E",
    });
    const current = heading.closest("section") as HTMLElement;
    expect(within(current).getByText("Overcast")).toBeInTheDocument();

    const call = fetchMock.mock.calls
      .map(([u]) => new URL(String(u)))
      .find((u) => u.hostname === "api.open-meteo.com");
    expect(call?.searchParams.get("latitude")).toBe("48.14");
    expect(call?.searchParams.get("longitude")).toBe("11.58");
    expect(localStorage.getItem(KEYS.recents) ?? "[]").not.toContain("48.14");
    expect(screen.queryByRole("heading", { name: "Recent cities" })).not.toBeInTheDocument();
  });

  it("deny: shows a clear message and search still works", async () => {
    mockOpenMeteo();
    setNavigatorGeolocation(fakeGeolocation({ error: 1 }));
    const user = userEvent.setup();
    renderApp();

    await user.click(button());
    expect(await screen.findByText(/Location access is blocked/)).toBeInTheDocument();
    expect(button()).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.type(searchBox(), "Berlin");
    await user.click(await screen.findByRole("option", { name: /Berlin, Berlin, Germany/ }));
    expect(
      await screen.findByRole("heading", { level: 2, name: "Berlin, Berlin, Germany" }),
    ).toBeInTheDocument();
  });

  it("missing API: explains it and leaves search usable", async () => {
    mockOpenMeteo();
    setNavigatorGeolocation(undefined);
    const user = userEvent.setup();
    renderApp();

    await user.click(button());
    expect(await screen.findByText(/This browser cannot share your location/)).toBeInTheDocument();
    expect(searchBox()).toBeEnabled();
    expect(screen.getByText("Search for a city to see its weather.")).toBeInTheDocument();
  });
});
