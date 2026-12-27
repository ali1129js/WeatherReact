import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Forecast, HourlyForecast } from "../api/schemas";
import { HourlyStrip } from "../components/HourlyStrip";
import { rainWindows, rainWindowsText } from "../lib/rainWindows";

const hour = (
  time: string,
  temperatureC: number,
  precipitationChance: number | null,
): HourlyForecast => ({
  time,
  temperatureC,
  weatherCode: 0,
  precipitationChance,
});

const hours: HourlyForecast[] = [
  hour("2026-06-03T08:00", 12, 10),
  hour("2026-06-03T12:00", 21.4, 40),
  hour("2026-06-03T15:00", 20, 70),
  hour("2026-06-03T20:00", 9.2, null),
];

function forecast(): Forecast {
  const today = ["2026-06-02T09:00", "2026-06-02T10:00", "2026-06-02T18:00"].map((t, i) =>
    hour(t, [14, 16, 25][i]!, [5, 60, 20][i]!),
  );
  return {
    timezone: "Europe/Berlin",
    current: {
      time: "2026-06-02T10:15",
      temperatureC: 16,
      feelsLikeC: 15,
      humidity: 50,
      windKmh: 10,
      weatherCode: 0,
      isDay: true,
    },
    days: [
      {
        date: "2026-06-02",
        weatherCode: 0,
        maxC: 25,
        minC: 12,
        precipitationChance: 20,
        precipitationMm: 0,
        sunrise: null,
        sunset: null,
      },
      {
        date: "2026-06-03",
        weatherCode: 0,
        maxC: 22,
        minC: 9,
        precipitationChance: 70,
        precipitationMm: 1,
        sunrise: null,
        sunset: null,
      },
    ],
    hourly: [...today, ...hours],
  };
}

const at = (h: number, chance: number | null): HourlyForecast =>
  hour("2026-06-03T" + String(h).padStart(2, "0") + ":00", 15, chance);

describe("rain windows (WX-29)", () => {
  it("groups consecutive rainy hours into windows", () => {
    const list = [at(13, 10), at(14, 50), at(15, 80), at(16, 20), at(19, 60)];
    expect(rainWindows(list)).toEqual([
      { start: "14:00", end: "16:00" },
      { start: "19:00", end: "20:00" },
    ]);
    expect(rainWindowsText(list)).toBe("Likely rain (50% or more): 14:00 to 16:00, 19:00 to 20:00");
  });

  it("uses the rounded chance shown on the hourly tiles", () => {
    expect(rainWindows([at(10, 49.5), at(11, 49.4)])).toEqual([{ start: "10:00", end: "11:00" }]);
  });

  it("ends a window at midnight", () => {
    expect(rainWindows([at(22, 70), at(23, 90)])).toEqual([{ start: "22:00", end: "24:00" }]);
  });

  it("splits windows at missing values and gaps", () => {
    const list = [at(10, 70), at(11, null), at(12, 70), at(14, 70)];
    expect(rainWindows(list)).toEqual([
      { start: "10:00", end: "11:00" },
      { start: "12:00", end: "13:00" },
      { start: "14:00", end: "15:00" },
    ]);
    expect(rainWindowsText(list)).toBe(
      "Likely rain (50% or more): 10:00 to 11:00, 12:00 to 13:00, 14:00 to 15:00 Some hours have no rain data.",
    );
  });

  it("reports dry hours and completely missing data", () => {
    expect(rainWindowsText([at(10, 0), at(11, 20)])).toBe(
      "No hours with a rain chance of 50% or more.",
    );
    expect(rainWindowsText([at(10, 0), at(11, null)])).toBe(
      "No hours with a rain chance of 50% or more. Some hours have no rain data.",
    );
    expect(rainWindowsText([at(10, null), at(11, null)])).toBe("No hourly rain data.");
  });

  it("follows the selected day and only counts upcoming hours today", () => {
    const f = forecast();
    const { rerender } = render(
      <HourlyStrip forecast={f} selectedDate="2026-06-02" onSelectDate={() => {}} units="metric" />,
    );
    expect(screen.getByTestId("hourly-rain-windows")).toHaveTextContent(
      "Likely rain (50% or more): 10:00 to 11:00",
    );
    rerender(
      <HourlyStrip forecast={f} selectedDate="2026-06-03" onSelectDate={() => {}} units="metric" />,
    );
    expect(screen.getByTestId("hourly-rain-windows")).toHaveTextContent(
      "Likely rain (50% or more): 15:00 to 16:00 Some hours have no rain data.",
    );
    const later: Forecast = { ...f, current: { ...f.current, time: "2026-06-02T11:00" } };
    rerender(
      <HourlyStrip
        forecast={later}
        selectedDate="2026-06-02"
        onSelectDate={() => {}}
        units="metric"
      />,
    );
    expect(screen.getByTestId("hourly-rain-windows")).toHaveTextContent(
      "No hours with a rain chance of 50% or more.",
    );
  });
});
