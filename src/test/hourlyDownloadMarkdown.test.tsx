import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Forecast } from "../api/schemas";
import { HourlyStrip } from "../components/HourlyStrip";
import { hoursForDay } from "../lib/format";
import { hourlyMarkdownFilename, hourlyToMarkdown } from "../lib/hourlyMarkdown";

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
    { time: "2026-10-30T09:00", temperatureC: 8.2, weatherCode: 61, precipitationChance: 75 },
    { time: "2026-10-30T12:00", temperatureC: 10.6, weatherCode: 80, precipitationChance: 85 },
  ],
};

const noop = () => {};

function captureDownload() {
  let blob: Blob | null = null;
  let name = "";
  vi.spyOn(URL, "createObjectURL").mockImplementation((b) => {
    blob = b as Blob;
    return "blob:hourly-md";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    name = this.download;
  });
  return {
    blob: () => blob as Blob | null,
    name: () => name,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("WX-26 hourlyMarkdownFilename", () => {
  it("lower-cases the city and turns spaces into dashes", () => {
    expect(hourlyMarkdownFilename("New York", "2026-10-30")).toBe("hourly-new-york-2026-10-30.md");
    expect(hourlyMarkdownFilename("  Berlin ", "2026-10-29")).toBe("hourly-berlin-2026-10-29.md");
  });

  it("leaves out the city part when no city is known", () => {
    expect(hourlyMarkdownFilename(undefined, "2026-10-29")).toBe("hourly-2026-10-29.md");
    expect(hourlyMarkdownFilename("   ", "2026-10-29")).toBe("hourly-2026-10-29.md");
  });
});

describe("WX-26 Download hourly .md", () => {
  it("sits next to Copy hourly as Markdown and saves the same Markdown for today", async () => {
    const dl = captureDownload();
    render(
      <HourlyStrip
        forecast={forecast}
        selectedDate="2026-10-29"
        onSelectDate={noop}
        units="metric"
        cityName="Berlin"
      />,
    );
    const copy = screen.getByRole("button", { name: "Copy hourly as Markdown" });
    const btn = screen.getByRole("button", { name: "Download hourly .md" });
    expect(copy.nextElementSibling).toBe(btn);
    expect(btn).toBeEnabled();
    const hourly = btn.closest(".hourly") as HTMLElement;
    expect(within(hourly).getByRole("status")).toHaveTextContent("");

    fireEvent.click(btn);
    expect(dl.name()).toBe("hourly-berlin-2026-10-29.md");
    const saved = dl.blob();
    expect(saved).not.toBeNull();
    expect(saved?.type).toBe("text/markdown;charset=utf-8");
    expect(await saved!.text()).toBe(
      hourlyToMarkdown(hoursForDay(forecast, "2026-10-29"), {
        cityName: "Berlin",
        date: "2026-10-29",
        isToday: true,
        units: "metric",
      }),
    );
    const status = within(hourly).getByRole("status");
    expect(status).toHaveTextContent("Hourly Markdown downloaded");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(within(hourly).getAllByRole("status")).toHaveLength(1);
  });

  it("uses the selected later day and °F in the saved file and its name", async () => {
    const dl = captureDownload();
    render(
      <HourlyStrip
        forecast={forecast}
        selectedDate="2026-10-30"
        onSelectDate={noop}
        units="imperial"
        cityName="New York"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Download hourly .md" }));
    expect(dl.name()).toBe("hourly-new-york-2026-10-30.md");
    const text = await dl.blob()!.text();
    expect(text.split("\n")[0]).toBe("# Hourly forecast - New York - Fri 30 Oct");
    expect(text).toContain("Temperature (°F)");
    expect(text).toBe(
      hourlyToMarkdown(hoursForDay(forecast, "2026-10-30"), {
        cityName: "New York",
        date: "2026-10-30",
        isToday: false,
        units: "imperial",
      }),
    );
  });

  it("replaces the download note with the copy result in the same status", async () => {
    captureDownload();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    render(
      <HourlyStrip
        forecast={forecast}
        selectedDate="2026-10-29"
        onSelectDate={noop}
        units="metric"
        cityName="Berlin"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Download hourly .md" }));
    expect(screen.getByRole("status")).toHaveTextContent("Hourly Markdown downloaded");
    fireEvent.click(screen.getByRole("button", { name: "Copy hourly as Markdown" }));
    await vi.waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Hourly Markdown copied to clipboard"),
    );
  });
});
