import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Forecast, Place } from "../api/schemas";
import { CurrentConditions } from "../components/CurrentConditions";
import { formatForecastText } from "../lib/forecastText";

const samplePlace: Place = {
  id: 2950159,
  name: "Berlin",
  latitude: 52.52437,
  longitude: 13.41053,
  country: "Germany",
  admin1: "Berlin",
};

const sampleForecast: Forecast = {
  timezone: "Europe/Berlin",
  current: {
    time: "2026-10-29T11:15",
    temperatureC: 12.4,
    feelsLikeC: 10.2,
    humidity: 71,
    windKmh: 16.1,
    weatherCode: 3,
    isDay: true,
  },
  days: [
    {
      date: "2026-10-29",
      weatherCode: 3,
      maxC: 13.1,
      minC: 7.0,
      precipitationChance: 10,
      precipitationMm: 0.4,
      sunrise: "2026-10-29T06:58",
      sunset: "2026-10-29T16:55",
    },
    {
      date: "2026-10-30",
      weatherCode: 61,
      maxC: 11.0,
      minC: 6.5,
      precipitationChance: 80,
      precipitationMm: 5.2,
      sunrise: "2026-10-30T07:00",
      sunset: "2026-10-30T16:53",
    },
  ],
  hourly: [],
};

describe("Copy forecast", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("formats current weather and selected day in metric and imperial units", () => {
    const secondDay = sampleForecast.days[1]!;
    const metric = formatForecastText(samplePlace, sampleForecast, "metric", secondDay.date);
    expect(metric).toContain("Weather for Berlin");
    expect(metric).toContain("°C");
    expect(metric).toContain("km/h");
    expect(metric).toContain(secondDay.date);

    const imperial = formatForecastText(samplePlace, sampleForecast, "imperial", secondDay.date);
    expect(imperial).toContain("°F");
    expect(imperial).toContain("mph");
  });

  it("copies the forecast text and shows Copied feedback on click", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(<CurrentConditions place={samplePlace} forecast={sampleForecast} units="metric" />);

    const btn = screen.getByRole("button", { name: "Copy forecast" });
    fireEvent.click(btn);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(btn.textContent).toBe("Copied");
    });

    expect(writeText.mock.calls[0]![0]).toContain("Weather for Berlin");
    expect(screen.getByRole("status").textContent).toContain("Forecast copied to clipboard");
  });
});
