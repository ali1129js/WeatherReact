import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { fetchForecast } from "../api/openMeteo";
import { forecastResponseSchema, type DayForecast } from "../api/schemas";
import { DayNotices } from "../components/DayNotices";
import { dayNotices } from "../lib/dayNotices";
import { createQueryClient } from "../lib/queryClient";
import { KEYS } from "../lib/storage";
import { berlinRaw, forecastBody, json, mockOpenMeteo } from "./fixtures";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const base = forecastResponseSchema.parse(forecastBody()).days[0]!;
const day = (patch: Partial<DayForecast>): DayForecast => ({
  ...base,
  minC: 5,
  windGustMaxKmh: 20,
  uvIndexMax: 1,
  ...patch,
});

function body(gusts: unknown[], uv: unknown[]) {
  const b = forecastBody();
  return { ...b, daily: { ...b.daily, wind_gusts_10m_max: gusts, uv_index_max: uv } };
}

async function openApp(payload: unknown) {
  const fetchMock = mockOpenMeteo({ forecast: () => json(payload) });
  const print = vi.spyOn(window, "print").mockImplementation(() => {});
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <App debounceMs={10} />
    </QueryClientProvider>,
  );
  await user.type(screen.getByRole("combobox", { name: "Search for a city" }), "Berlin");
  await user.click(await screen.findByRole("option", { name: /Berlin, Berlin, Germany/ }));
  await screen.findByRole("region", { name: "Next 5 days" });
  return { user, fetchMock, print };
}

const panel = () => within(screen.getByRole("region", { name: /^Gusts, UV and notices for/ }));

describe("WX-34 day notices", () => {
  it("requests gusts and UV in the existing forecast request", async () => {
    const fetchMock = mockOpenMeteo();
    await fetchForecast({
      id: berlinRaw.id,
      name: berlinRaw.name,
      latitude: berlinRaw.latitude,
      longitude: berlinRaw.longitude,
      country: berlinRaw.country,
      admin1: berlinRaw.admin1,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = new URL(String(fetchMock.mock.calls[0]![0]));
    const daily = url.searchParams.get("daily")!.split(",");
    expect(daily).toEqual(
      expect.arrayContaining(["temperature_2m_min", "wind_gusts_10m_max", "uv_index_max"]),
    );
    expect([...url.searchParams.keys()].some((k) => /key|token/i.test(k))).toBe(false);
  });

  it("shows notices at and beyond each threshold", () => {
    expect(dayNotices(day({ minC: 0.1 }), "metric")).toEqual([]);
    expect(dayNotices(day({ minC: 0 }), "metric").map((n) => n.id)).toEqual(["frost"]);
    expect(dayNotices(day({ minC: -3 }), "metric").map((n) => n.id)).toEqual(["frost"]);
    expect(dayNotices(day({ windGustMaxKmh: 49.9 }), "metric")).toEqual([]);
    expect(dayNotices(day({ windGustMaxKmh: 50 }), "metric").map((n) => n.id)).toEqual(["gust"]);
    expect(dayNotices(day({ windGustMaxKmh: 70 }), "metric").map((n) => n.id)).toEqual(["gust"]);
    expect(dayNotices(day({ uvIndexMax: 5.9 }), "metric")).toEqual([]);
    expect(dayNotices(day({ uvIndexMax: 6 }), "metric").map((n) => n.id)).toEqual(["uv"]);
    expect(dayNotices(day({ uvIndexMax: 8 }), "metric").map((n) => n.id)).toEqual(["uv"]);
  });

  it.each([
    [0, "0 (Low)"],
    [3, "3 (Moderate)"],
    [6, "6 (High)"],
    [8, "8 (Very high)"],
    [11, "11 (Extreme)"],
  ])("shows the WHO category for UV %s", (uv, text) => {
    render(<DayNotices day={day({ uvIndexMax: uv })} units="metric" />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("converts gusts to the selected unit", async () => {
    localStorage.setItem(KEYS.units, JSON.stringify("imperial"));
    await openApp(body([80, 40, 40, 40, 40, 40], [2, 2, 2, 2, 2, 2]));
    expect(panel().getByText("50 mph")).toBeInTheDocument();
    expect(panel().getByText(/Gusts up to 50 mph/)).toBeInTheDocument();
    cleanup();
    render(<DayNotices day={day({ windGustMaxKmh: 80 })} units="metric" />);
    expect(screen.getByText("80 km/h")).toBeInTheDocument();
  });

  it("shows null values as not available", async () => {
    const parsed = forecastResponseSchema.parse(
      body([null, 10, 10, 10, 10, 10], [null, 1, 1, 1, 1, 1]),
    );
    expect(parsed.days[0]).toMatchObject({ windGustMaxKmh: null, uvIndexMax: null });
    render(<DayNotices day={parsed.days[0]!} units="metric" />);
    expect(screen.getAllByText("Not available")).toHaveLength(2);
  });

  it("keeps older cached forecasts working", async () => {
    localStorage.setItem(KEYS.units, JSON.stringify("metric"));
    const { user } = await openApp(forecastBody());
    expect(panel().getAllByText("Not available")).toHaveLength(2);
    expect(screen.getByRole("region", { name: "Next 5 days" })).toBeInTheDocument();
    const forecast = screen.getByRole("region", { name: "Next 5 days" });
    await user.click(within(forecast).getAllByRole("button", { pressed: false })[2]!);
    expect(panel().getByText("Frost:")).toBeInTheDocument();
    expect(panel().getAllByText("Not available")).toHaveLength(2);
  });

  it("shows the selected day and keeps it for printing", async () => {
    localStorage.setItem(KEYS.units, JSON.stringify("metric"));
    const { user, print } = await openApp(body([30, 65, 30, 30, 30, 30], [1, 7.5, 1, 1, 1, 1]));
    expect(panel().getByText("30 km/h")).toBeInTheDocument();
    expect(panel().getByText("No frost, strong gusts or high UV expected.")).toBeInTheDocument();

    const forecast = screen.getByRole("region", { name: "Next 5 days" });
    await user.click(within(forecast).getAllByRole("button", { pressed: false })[0]!);
    expect(panel().getByRole("heading", { level: 2 })).toHaveTextContent("Fri 30 Oct");
    expect(panel().getByText("65 km/h")).toBeInTheDocument();
    expect(panel().getByText("7.5 (High)")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Print" }));
    expect(print).toHaveBeenCalledTimes(1);
    const section = screen.getByRole("region", { name: /^Gusts, UV and notices for/ });
    expect(section).toHaveTextContent("Strong wind gusts:");
    expect(section).toHaveTextContent("High UV:");
    expect(section).toHaveTextContent(
      "These notices are derived from the forecast and are not official weather warnings.",
    );
    expect(section.closest(".no-print")).toBeNull();
    const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");
    expect(css).toMatch(/@media print\s*{\s*\.day-notices\s*{/);
    expect(css).not.toMatch(/\.day-notices[^{}]*{\s*display:\s*none/);
  });
});
