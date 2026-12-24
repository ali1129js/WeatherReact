import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { DayForecast } from "../api/schemas";
import { WeekSummary } from "../components/WeekSummary";
import { isRainyDay, summarizeWeek } from "../lib/weekSummary";

const day = (
  date: string,
  minC: number,
  maxC: number,
  precipitationMm: number | null,
  precipitationChance: number | null = null,
): DayForecast => ({
  date,
  weatherCode: 0,
  minC,
  maxC,
  precipitationChance,
  precipitationMm,
  sunrise: null,
  sunset: null,
});

const days: DayForecast[] = [
  day("2026-06-02", 10, 20, 0),
  day("2026-06-03", 8, 18, 2.4),
  day("2026-06-04", 12, 24, null, 70),
  day("2026-06-05", 11, 21, null, 20),
  day("2026-06-06", 9, 19, 0.2),
];

describe("weekSummary (WX-20)", () => {
  it("returns null for no days", () => {
    expect(summarizeWeek([], "metric")).toBeNull();
  });

  it("computes min, max, average and rainy days in °C", () => {
    expect(summarizeWeek(days, "metric")).toEqual({
      days: 5,
      min: 8,
      max: 24,
      average: 15, // daily means 15, 13, 18, 16, 14 -> 15.2
      rainyDays: 3,
    });
  });

  it("converts temperatures to °F", () => {
    // 8 °C = 46.4 °F, 24 °C = 75.2 °F, 15.2 °C = 59.36 °F
    expect(summarizeWeek(days, "imperial")).toMatchObject({ min: 46, max: 75, average: 59 });
  });

  it("decides rainy days from the amount first, then from the chance", () => {
    expect(isRainyDay({ precipitationMm: 0, precipitationChance: 90 })).toBe(false);
    expect(isRainyDay({ precipitationMm: 0.1, precipitationChance: 0 })).toBe(true);
    expect(isRainyDay({ precipitationMm: null, precipitationChance: 50 })).toBe(true);
    expect(isRainyDay({ precipitationMm: null, precipitationChance: null })).toBe(false);
  });
});

describe("WeekSummary strip (WX-20)", () => {
  it("renders the summary in the chosen unit", () => {
    render(<WeekSummary days={days} units="imperial" />);
    expect(screen.getByRole("heading", { name: "5-day summary" })).toBeInTheDocument();
    expect(screen.getByTestId("week-min")).toHaveTextContent("46°F");
    expect(screen.getByTestId("week-max")).toHaveTextContent("75°F");
    expect(screen.getByTestId("week-average")).toHaveTextContent("59°F");
    expect(screen.getByTestId("week-rainy")).toHaveTextContent("3 of 5");
  });

  it("renders nothing when there are no forecast days", () => {
    const { container } = render(<WeekSummary days={[]} units="metric" />);
    expect(container).toBeEmptyDOMElement();
  });
});
