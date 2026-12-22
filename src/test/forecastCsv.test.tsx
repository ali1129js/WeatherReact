import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DayForecast, Forecast } from "../api/schemas";
import { ForecastList } from "../components/ForecastList";
import { escapeCsvCell, forecastToCsv } from "../lib/forecastCsv";

const sampleDays: DayForecast[] = [
  {
    date: "2026-06-02",
    weatherCode: 0,
    maxC: 20,
    minC: -5,
    precipitationChance: 10,
    precipitationMm: 0,
    sunrise: null,
    sunset: null,
  },
  {
    date: "2026-06-03",
    weatherCode: 61,
    maxC: 0,
    minC: -10,
    precipitationChance: null,
    precipitationMm: null,
    sunrise: null,
    sunset: null,
  },
];

describe("forecastCsv", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("escapes RFC-4180 special characters and neutralizes spreadsheet formulas", () => {
    expect(escapeCsvCell("Clear")).toBe("Clear");
    expect(escapeCsvCell("Rain, heavy")).toBe('"Rain, heavy"');
    expect(escapeCsvCell('Say "hi"')).toBe('"Say ""hi"""');
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell("+1+2")).toBe("'+1+2");
    expect(escapeCsvCell("@CMD")).toBe("'@CMD");
    expect(escapeCsvCell("-CMD()")).toBe("'-CMD()");
    expect(escapeCsvCell(-5)).toBe("-5");
  });

  it("formats metric and imperial units accurately", () => {
    const metric = forecastToCsv(sampleDays, "metric");
    const metricLines = metric.split("\r\n");
    expect(metricLines[0]).toBe("Date,Condition,High (°C),Low (°C),Rain Chance (%)");
    expect(metricLines[1]).toBe("2026-06-02,Clear sky,20,-5,10");
    expect(metricLines[2]).toBe("2026-06-03,Light rain,0,-10,");

    const imperial = forecastToCsv(sampleDays, "imperial");
    const imperialLines = imperial.split("\r\n");
    expect(imperialLines[0]).toBe("Date,Condition,High (°F),Low (°F),Rain Chance (%)");
    expect(imperialLines[1]).toBe("2026-06-02,Clear sky,68,23,10");
    expect(imperialLines[2]).toBe("2026-06-03,Light rain,32,14,");
  });

  it("returns header row only for an empty forecast", () => {
    expect(forecastToCsv([], "metric")).toBe("Date,Condition,High (°C),Low (°C),Rain Chance (%)");
  });

  it("triggers CSV download from ForecastList Export CSV button", () => {
    const createObjectURL = vi.fn().mockReturnValue("blob:forecast");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { ...URL, createObjectURL, revokeObjectURL });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    const forecast: Forecast = {
      timezone: "Europe/Berlin",
      current: {
        time: "2026-06-01T12:00",
        temperatureC: 18,
        feelsLikeC: 17,
        humidity: 50,
        windKmh: 10,
        weatherCode: 0,
        isDay: true,
      },
      days: [
        {
          date: "2026-06-01",
          weatherCode: 0,
          maxC: 19,
          minC: 10,
          precipitationChance: 0,
          precipitationMm: 0,
          sunrise: null,
          sunset: null,
        },
        ...sampleDays,
      ],
      hourly: [],
    };

    render(<ForecastList forecast={forecast} units="metric" />);
    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:forecast");
    vi.unstubAllGlobals();
  });
});
