import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DayForecast, Forecast } from "../api/schemas";
import { ForecastList } from "../components/ForecastList";
import { escapeMarkdownCell, forecastToMarkdown } from "../lib/forecastMarkdown";

const sampleDays: DayForecast[] = [
  {
    date: "2026-10-12",
    weatherCode: 0,
    maxC: 20,
    minC: 10,
    precipitationChance: 15,
    precipitationMm: 0,
    sunrise: null,
    sunset: null,
  },
  {
    date: "2026-10-13",
    weatherCode: 61,
    maxC: 15,
    minC: 8,
    precipitationChance: null,
    precipitationMm: 3,
    sunrise: null,
    sunset: null,
  },
];

describe("forecastToMarkdown", () => {
  it("escapes pipes, backslashes, and newlines", () => {
    expect(escapeMarkdownCell("Line 1\nLine 2 | pipe\\end")).toBe("Line 1 Line 2 \\| pipe\\\\end");
  });

  it("formats a daily Markdown table in °C and °F with city heading", () => {
    const mdC = forecastToMarkdown(sampleDays, "metric", "Berlin | Center\nDE");
    expect(mdC).toContain("# Forecast — Berlin \\| Center DE");
    expect(mdC).toContain("| Date | Condition | High (°C) | Low (°C) | Rain Chance (%) |");
    expect(mdC).toContain("| 20 | 10 | 15% |");
    expect(mdC).toContain("| 15 | 8 | — |");

    const mdF = forecastToMarkdown(sampleDays, "imperial", "Berlin");
    expect(mdF).toContain("| Date | Condition | High (°F) | Low (°F) | Rain Chance (%) |");
    expect(mdF).toContain("| 68 | 50 | 15% |");
  });
});

describe("ForecastList Download .md button", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("triggers a .md file download when clicked", async () => {
    const user = userEvent.setup();
    const createObjectURL = vi.fn().mockReturnValue("blob:mock-md");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: revokeObjectURL, configurable: true });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    const forecast: Forecast = {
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
      days: [
        {
          date: "2026-10-11",
          weatherCode: 0,
          maxC: 19,
          minC: 9,
          precipitationChance: 5,
          precipitationMm: 0,
          sunrise: null,
          sunset: null,
        },
        ...sampleDays,
      ],
      hourly: [],
    };

    render(<ForecastList forecast={forecast} units="metric" cityName="Berlin" />);
    await user.click(screen.getByRole("button", { name: "Download .md" }));

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blob = createObjectURL.mock.calls[0]?.[0] as Blob;
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toContain("text/markdown");
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:mock-md");
  });
});
