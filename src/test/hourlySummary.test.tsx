import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Forecast, HourlyForecast } from "../api/schemas";
import { HourlyStrip } from "../components/HourlyStrip";
import { hourlySummaryForDay, summarizeHours } from "../lib/hourlySummary";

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

describe("hourlySummary (WX-21)", () => {
  it("returns null for no hours", () => {
    expect(summarizeHours([], "metric")).toBeNull();
  });

  it("finds the warmest and coldest hour with times and the highest rain chance in °C", () => {
    expect(summarizeHours(hours, "metric")).toEqual({
      hours: 4,
      warmest: { time: "12:00", temp: 21 },
      coldest: { time: "20:00", temp: 9 },
      rainiest: { time: "15:00", chance: 70 },
    });
  });

  it("converts temperatures to °F", () => {
    const s = summarizeHours(hours, "imperial")!;
    expect(s.warmest.temp).toBe(71);
    expect(s.coldest.temp).toBe(49);
  });

  it("keeps the earlier hour on a tie and returns null rain when no chance is known", () => {
    const tie = [hour("2026-06-03T08:00", 15, null), hour("2026-06-03T09:00", 15, null)];
    const s = summarizeHours(tie, "metric")!;
    expect(s.warmest.time).toBe("08:00");
    expect(s.coldest.time).toBe("08:00");
    expect(s.rainiest).toBeNull();
  });

  it("uses the same hours as the strip: today only counts the upcoming hours", () => {
    const f = forecast();
    const today = hourlySummaryForDay(f, "2026-06-02", "metric")!;
    expect(today.hours).toBe(2);
    expect(today.warmest).toEqual({ time: "18:00", temp: 25 });
    expect(today.coldest).toEqual({ time: "10:00", temp: 16 });
    expect(hourlySummaryForDay(f, "2026-06-03", "metric")!.hours).toBe(4);
  });
});

describe("HourlyStrip hourly summary (WX-21)", () => {
  it("shows the summary for the selected day and follows the unit", () => {
    const f = forecast();
    const { rerender } = render(
      <HourlyStrip forecast={f} selectedDate="2026-06-03" onSelectDate={() => {}} units="metric" />,
    );
    expect(screen.getByTestId("hourly-summary")).toBeInTheDocument();
    expect(screen.getByTestId("hourly-warmest")).toHaveTextContent("21°C at 12:00");
    expect(screen.getByTestId("hourly-coldest")).toHaveTextContent("9°C at 20:00");
    expect(screen.getByTestId("hourly-rainiest")).toHaveTextContent("70% at 15:00");

    rerender(
      <HourlyStrip
        forecast={f}
        selectedDate="2026-06-03"
        onSelectDate={() => {}}
        units="imperial"
      />,
    );
    expect(screen.getByTestId("hourly-warmest")).toHaveTextContent("71°F at 12:00");
    expect(screen.getByTestId("hourly-coldest")).toHaveTextContent("49°F at 20:00");
  });
});
