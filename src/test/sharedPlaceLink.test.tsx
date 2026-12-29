import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { createQueryClient } from "../lib/queryClient";
import { KEYS } from "../lib/storage";
import { parseUrlState, serializeUrlState } from "../lib/urlState";
import { forecastBody, geocodingBody, json, mockOpenMeteo } from "./fixtures";

const parisFrance = {
  id: 2988507,
  name: "Paris",
  latitude: 48.85341,
  longitude: 2.3488,
  country: "France",
  admin1: "Île-de-France",
};
const parisTexas = {
  id: 4717560,
  name: "Paris",
  latitude: 33.66094,
  longitude: -95.55551,
  country: "United States",
  admin1: "Texas",
};

function renderApp() {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <App debounceMs={0} />
    </QueryClientProvider>,
  );
}

const params = () => new URLSearchParams(window.location.search);

function forecastCalls(fetchMock: ReturnType<typeof mockOpenMeteo>): URL[] {
  return fetchMock.mock.calls
    .map(([u]) => new URL(String(u)))
    .filter((u) => u.hostname === "api.open-meteo.com");
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("WX-33 exact city from a shared weather link", () => {
  it("parses id and coordinates and ignores invalid ones", () => {
    expect(parseUrlState("?city=Paris&id=4717560&lat=33.66&lon=-95.56")).toMatchObject({
      city: "Paris",
      id: 4717560,
      lat: 33.66,
      lon: -95.56,
    });
    expect(parseUrlState("?city=Paris&id=abc&lat=33.66&lon=-95.56").id).toBeNull();
    expect(parseUrlState("?city=Paris&id=-1").id).toBeNull();
    expect(parseUrlState("?city=Paris&id=4717560&lat=123&lon=-95.56")).toMatchObject({
      lat: null,
      lon: null,
    });
    expect(parseUrlState("?city=Paris&lat=33.66")).toMatchObject({ lat: null, lon: null });
    expect(
      serializeUrlState({
        city: "Paris",
        unit: null,
        place: { id: 4717560, latitude: 33.66094, longitude: -95.55551 },
      }),
    ).toBe("?city=Paris&id=4717560&lat=33.66&lon=-95.56");
    expect(
      serializeUrlState(
        { city: "Your location", unit: null, place: null },
        "?city=Paris&id=1&lat=2&lon=3",
      ),
    ).toBe("?city=Your+location");
  });

  it("writes the chosen place id and rounded coordinates into the link", async () => {
    mockOpenMeteo({ geocoding: () => json(geocodingBody([parisFrance, parisTexas])) });
    const user = userEvent.setup();
    renderApp();
    await user.type(screen.getByRole("combobox", { name: "Search for a city" }), "Paris");
    const options = await screen.findAllByRole("option");
    await user.click(options[1]!);
    await screen.findByRole("heading", { level: 2, name: /Paris, Texas/ });
    await waitFor(() => expect(params().get("id")).toBe("4717560"));
    expect(params().get("city")).toBe("Paris");
    expect(params().get("lat")).toBe("33.66");
    expect(params().get("lon")).toBe("-95.56");
  });

  it("opens the exact place from the coordinates when it is not saved, also after a reload", async () => {
    const fetchMock = mockOpenMeteo({
      geocoding: () => json(geocodingBody([parisFrance, parisTexas])),
      forecast: () => json(forecastBody()),
    });
    window.history.replaceState(null, "", "/?city=Paris&id=4717560&lat=33.66&lon=-95.56");
    const first = renderApp();
    await screen.findByRole("heading", { level: 2, name: /^Paris/ });
    await waitFor(() => expect(forecastCalls(fetchMock).length).toBeGreaterThan(0));
    expect(forecastCalls(fetchMock)[0]!.searchParams.get("latitude")).toBe("33.66");
    expect(forecastCalls(fetchMock)[0]!.searchParams.get("longitude")).toBe("-95.56");
    expect(params().get("id")).toBe("4717560");
    first.unmount();

    renderApp();
    await screen.findByRole("heading", { level: 2, name: /^Paris/ });
    await waitFor(() => expect(forecastCalls(fetchMock).length).toBeGreaterThan(1));
    expect(forecastCalls(fetchMock).at(-1)!.searchParams.get("latitude")).toBe("33.66");
  });

  it("prefers a saved city with the same id over the coordinates in the link", async () => {
    localStorage.setItem(KEYS.recents, JSON.stringify([parisTexas]));
    const fetchMock = mockOpenMeteo();
    window.history.replaceState(null, "", "/?city=Paris&id=4717560&lat=10&lon=10");
    renderApp();
    await screen.findByRole("heading", { level: 2, name: "Paris, Texas, United States" });
    await waitFor(() => expect(forecastCalls(fetchMock).length).toBeGreaterThan(0));
    expect(forecastCalls(fetchMock)[0]!.searchParams.get("latitude")).toBe("33.66094");
  });

  it("keeps old links with only a city name working", async () => {
    const fetchMock = mockOpenMeteo({
      geocoding: () => json(geocodingBody([parisFrance, parisTexas])),
    });
    window.history.replaceState(null, "", "/?city=Paris");
    renderApp();
    await screen.findByRole("heading", { level: 2, name: "Paris, Île-de-France, France" });
    expect(forecastCalls(fetchMock)[0]!.searchParams.get("latitude")).toBe("48.85341");
    await waitFor(() => expect(params().get("id")).toBe("2988507"));
  });

  it("falls back to the city name when the id or coordinates are invalid", async () => {
    const fetchMock = mockOpenMeteo({
      geocoding: () => json(geocodingBody([parisFrance, parisTexas])),
    });
    window.history.replaceState(null, "", "/?city=Paris&id=oops&lat=999&lon=-95.56");
    renderApp();
    await screen.findByRole("heading", { level: 2, name: "Paris, Île-de-France, France" });
    expect(forecastCalls(fetchMock)[0]!.searchParams.get("latitude")).toBe("48.85341");
  });

  it("never writes coordinates for the user's own location and removes them when switching to it", async () => {
    mockOpenMeteo({ geocoding: () => json(geocodingBody([parisFrance, parisTexas])) });
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (ok: PositionCallback) =>
          ok({ coords: { latitude: 48.137154, longitude: 11.576124 } } as GeolocationPosition),
      },
    });
    const user = userEvent.setup();
    window.history.replaceState(null, "", "/?city=Paris&id=4717560&lat=33.66&lon=-95.56");
    renderApp();
    await screen.findByRole("heading", { level: 2, name: /^Paris/ });
    await waitFor(() => expect(params().get("id")).toBe("4717560"));

    await user.click(screen.getByRole("button", { name: "Use my location" }));
    await screen.findByRole("heading", { level: 2, name: "Your location, 48.14° N, 11.58° E" });
    await waitFor(() => expect(params().get("id")).toBeNull());
    expect(params().get("lat")).toBeNull();
    expect(params().get("lon")).toBeNull();
    expect(window.location.search).not.toContain("48.14");

    await user.type(screen.getByRole("combobox", { name: "Search for a city" }), "Paris");
    const options = await screen.findAllByRole("option");
    await user.click(options[0]!);
    await screen.findByRole("heading", { level: 2, name: "Paris, Île-de-France, France" });
    await waitFor(() => expect(params().get("id")).toBe("2988507"));
  });

  it("keeps the link parameters when a link lookup fails and is retried", async () => {
    const user = userEvent.setup();
    let calls = 0;
    mockOpenMeteo({
      geocoding: () => {
        calls += 1;
        return json({}, 500);
      },
    });
    window.history.replaceState(null, "", "/?city=Paris&id=4717560&unit=imperial");
    renderApp();
    const alert = await screen.findByRole("alert");
    await waitFor(() => expect(params().get("city")).toBe("Paris"));
    expect(params().get("id")).toBe("4717560");
    expect(params().get("unit")).toBe("imperial");
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(calls).toBe(2));
    expect(params().get("city")).toBe("Paris");
    expect(params().get("id")).toBe("4717560");
    expect(params().get("unit")).toBe("imperial");
  });
});
