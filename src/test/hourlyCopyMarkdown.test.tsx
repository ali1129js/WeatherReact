import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Forecast } from "../api/schemas";
import { HourlyStrip } from "../components/HourlyStrip";
import { hoursForDay } from "../lib/format";
import { hourlyToMarkdown } from "../lib/hourlyMarkdown";

const forecast: Forecast = {
  timezone: "Europe/Berlin",
  current: {
    time: "2026-10-29T11:15",
    temperatureC: 13,
    feelsLikeC: 12,
    humidity: 60,
    windKmh: 10,
    weatherCode: 3,
    isDay: true,
  },
  days: ["2026-10-29", "2026-10-30"].map((date) => ({
    date,
    weatherCode: 3,
    maxC: 15,
    minC: 8,
    precipitationChance: 10,
    precipitationMm: 0,
    sunrise: null,
    sunset: null,
  })),
  hourly: [
    { time: "2026-10-29T10:00", temperatureC: 11.2, weatherCode: 3, precipitationChance: 5 },
    { time: "2026-10-29T11:00", temperatureC: 13.2, weatherCode: 3, precipitationChance: 10 },
    { time: "2026-10-29T12:00", temperatureC: 14.0, weatherCode: 2, precipitationChance: null },
    { time: "2026-10-29T13:00", temperatureC: 14.6, weatherCode: 61, precipitationChance: 35 },
    { time: "2026-10-30T09:00", temperatureC: 8.2, weatherCode: 61, precipitationChance: 75 },
    { time: "2026-10-30T12:00", temperatureC: 10.6, weatherCode: 80, precipitationChance: 85 },
  ],
};

function stubClipboard(writeText: ReturnType<typeof vi.fn> | undefined) {
  Object.defineProperty(navigator, "clipboard", {
    value: writeText ? { writeText } : undefined,
    configurable: true,
  });
}

const noop = () => {};
const copyButton = () => screen.getByRole("button", { name: /Copy hourly as Markdown|Copied/ });

describe("WX-25 Copy hourly as Markdown", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("sits in the hourly section and copies only today's upcoming hours with the city and Today", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);
    render(
      <HourlyStrip
        forecast={forecast}
        selectedDate="2026-10-29"
        onSelectDate={noop}
        units="metric"
        cityName="Berlin"
      />,
    );
    const btn = screen.getByRole("button", { name: "Copy hourly as Markdown" });
    expect(btn.closest(".hourly")).not.toBeNull();

    fireEvent.click(btn);
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const copied = writeText.mock.calls[0]?.[0] as string;
    expect(copied).toBe(
      hourlyToMarkdown(hoursForDay(forecast, "2026-10-29"), {
        cityName: "Berlin",
        date: "2026-10-29",
        isToday: true,
        units: "metric",
      }),
    );
    expect(copied.split("\n")[0]).toBe("# Hourly forecast - Berlin - Today");
    expect(copied).not.toContain("| 10:00 |");
    expect(copied).toContain("| 11:00 |");
    await waitFor(() => expect(btn.textContent).toBe("Copied"));
    const status = within(btn.closest(".hourly") as HTMLElement).getByRole("status");
    expect(status).toHaveTextContent("Hourly Markdown copied to clipboard");
    expect(status).toHaveAttribute("aria-live", "polite");
  });

  it("copies the selected later day and respects °F", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);
    render(
      <HourlyStrip
        forecast={forecast}
        selectedDate="2026-10-30"
        onSelectDate={noop}
        units="imperial"
        cityName="Berlin"
      />,
    );
    fireEvent.click(copyButton());
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const copied = writeText.mock.calls[0]?.[0] as string;
    expect(copied.split("\n")[0]).toBe("# Hourly forecast - Berlin - Fri 30 Oct");
    expect(copied).toContain("Temperature (°F)");
    expect(copied).toContain("| 09:00 |");
    expect(copied).toContain("| 12:00 |");
  });

  it("shows Copied for 2 seconds and then returns to the label", async () => {
    vi.useFakeTimers();
    stubClipboard(vi.fn().mockResolvedValue(undefined));
    render(
      <HourlyStrip
        forecast={forecast}
        selectedDate="2026-10-29"
        onSelectDate={noop}
        units="metric"
      />,
    );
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
    expect(copyButton().textContent).toBe("Copy hourly as Markdown");
  });

  it("announces a failure politely when the clipboard refuses", async () => {
    stubClipboard(vi.fn().mockRejectedValue(new Error("denied")));
    render(
      <HourlyStrip
        forecast={forecast}
        selectedDate="2026-10-29"
        onSelectDate={noop}
        units="metric"
      />,
    );
    fireEvent.click(copyButton());
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Could not copy the hourly Markdown"),
    );
    expect(copyButton().textContent).toBe("Copy hourly as Markdown");
  });

  it("announces a failure when the clipboard is unavailable", async () => {
    stubClipboard(undefined);
    render(
      <HourlyStrip
        forecast={forecast}
        selectedDate="2026-10-29"
        onSelectDate={noop}
        units="metric"
      />,
    );
    fireEvent.click(copyButton());
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Could not copy the hourly Markdown"),
    );
  });
});
