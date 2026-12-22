import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Forecast, Place } from "../api/schemas";
import { CurrentConditions } from "../components/CurrentConditions";
import { formatCurrentConditionsText } from "../lib/currentText";

const PLACE: Place = {
  id: 1,
  name: "Berlin",
  admin1: "Berlin",
  country: "Germany",
  latitude: 52.52,
  longitude: 13.4,
};

const FORECAST: Forecast = {
  timezone: "Europe/Berlin",
  current: {
    time: "2026-12-22T10:00",
    temperatureC: 10,
    feelsLikeC: 8,
    humidity: 70,
    windKmh: 15,
    weatherCode: 0,
    isDay: true,
  },
  hourly: [],
  days: [
    {
      date: "2026-12-22",
      weatherCode: 0,
      maxC: 12,
      minC: 4,
      precipitationChance: 35,
      precipitationMm: 1.2,
      sunrise: "2026-12-22T08:14",
      sunset: "2026-12-22T15:56",
    },
  ],
};

describe("formatCurrentConditionsText", () => {
  it("formats metric current conditions with rain chance, sunrise, and sunset", () => {
    const text = formatCurrentConditionsText(PLACE, FORECAST, "metric");
    expect(text).toContain("Berlin, Berlin, Germany — 10°C, Clear sky");
    expect(text).toContain("Rain chance: 35%");
    expect(text).toContain("Sunrise: 08:14");
    expect(text).toContain("Sunset: 15:56");
  });

  it("formats imperial current conditions in °F", () => {
    const text = formatCurrentConditionsText(PLACE, FORECAST, "imperial");
    expect(text).toContain("50°F");
  });
});

describe("CurrentConditions Copy button", () => {
  it("copies plain-text current conditions and announces polite status", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(<CurrentConditions place={PLACE} forecast={FORECAST} units="metric" />);
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        expect.stringContaining("Berlin, Berlin, Germany — 10°C, Clear sky"),
      );
      expect(screen.getByRole("status")).toHaveTextContent(
        "Current conditions copied to clipboard",
      );
    });
  });
});
