import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DayForecast, Forecast } from "../api/schemas";
import { ForecastList } from "../components/ForecastList";
import { forecastToMarkdown } from "../lib/forecastMarkdown";

const day = (date: string, maxC: number, minC: number): DayForecast => ({
  date,
  weatherCode: 0,
  maxC,
  minC,
  precipitationChance: 10,
  precipitationMm: 0,
  sunrise: null,
  sunset: null,
});

function makeForecast(days: DayForecast[]): Forecast {
  return {
    timezone: "Europe/Berlin",
    current: {
      time: "2026-10-11T12:00",
      temperatureC: 18,
      feelsLikeC: 17,
      humidity: 60,
      windKmh: 10,
      weatherCode: 0,
      isDay: true,
    },
    days,
    hourly: [],
  };
}

const forecast = makeForecast([
  day("2026-10-11", 19, 9),
  day("2026-10-12", 20, 10),
  day("2026-10-13", 15, 8),
]);
const shownDays = forecast.days.slice(1, 6);

function stubClipboard(writeText: ReturnType<typeof vi.fn> | undefined) {
  Object.defineProperty(navigator, "clipboard", {
    value: writeText ? { writeText } : undefined,
    configurable: true,
  });
}

const copyButton = () => screen.getByRole("button", { name: /Copy as Markdown|Copied/ });

describe("WX-24 Copy as Markdown in the forecast actions", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("sits in the forecast actions and copies exactly forecastToMarkdown for the days shown in °C", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);
    render(<ForecastList forecast={forecast} units="metric" cityName="Berlin" />);
    const btn = screen.getByRole("button", { name: "Copy as Markdown" });
    expect(btn.closest(".forecast-actions")).not.toBeNull();

    fireEvent.click(btn);
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const copied = writeText.mock.calls[0]?.[0] as string;
    expect(copied).toBe(forecastToMarkdown(shownDays, "metric", "Berlin"));
    expect(copied).toContain("High (°C)");
    await waitFor(() => expect(btn.textContent).toBe("Copied"));
    expect(screen.getByRole("status")).toHaveTextContent("Forecast Markdown copied to clipboard");
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
  });

  it("respects °F", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);
    render(<ForecastList forecast={forecast} units="imperial" cityName="Berlin" />);
    fireEvent.click(copyButton());
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const copied = writeText.mock.calls[0]?.[0] as string;
    expect(copied).toBe(forecastToMarkdown(shownDays, "imperial", "Berlin"));
    expect(copied).toContain("High (°F)");
  });

  it("shows Copied for 2 seconds and then returns to Copy as Markdown", async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);
    render(<ForecastList forecast={forecast} units="metric" cityName="Berlin" />);
    await act(async () => {
      fireEvent.click(copyButton());
    });
    expect(copyButton().textContent).toBe("Copied");
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyButton().textContent).toBe("Copied");
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyButton().textContent).toBe("Copy as Markdown");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("announces a failure politely when the clipboard refuses", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    stubClipboard(writeText);
    render(<ForecastList forecast={forecast} units="metric" cityName="Berlin" />);
    fireEvent.click(copyButton());
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Could not copy the forecast Markdown"),
    );
    expect(copyButton().textContent).toBe("Copy as Markdown");
  });

  it("announces a failure when the clipboard is unavailable", async () => {
    stubClipboard(undefined);
    render(<ForecastList forecast={forecast} units="metric" cityName="Berlin" />);
    fireEvent.click(copyButton());
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Could not copy the forecast Markdown"),
    );
  });

  it("is disabled when no days are shown", () => {
    render(<ForecastList forecast={makeForecast([day("2026-10-11", 19, 9)])} units="metric" />);
    expect(screen.getByRole("button", { name: "Copy as Markdown" })).toBeDisabled();
  });
});
