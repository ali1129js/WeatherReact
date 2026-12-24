import { describe, expect, it } from "vitest";
import type { HourlyForecast } from "../api/schemas";
import { hourlyDayLabel, hourlyToMarkdown } from "../lib/hourlyMarkdown";

const hours: HourlyForecast[] = [
  { time: "2026-10-29T11:00", temperatureC: 13.2, weatherCode: 3, precipitationChance: 10 },
  { time: "2026-10-29T12:00", temperatureC: -0.4, weatherCode: 2, precipitationChance: null },
  { time: "2026-10-29T13:00", temperatureC: 14.6, weatherCode: 61, precipitationChance: 34.6 },
];

describe("WX-25 hourlyToMarkdown", () => {
  it("builds a heading with the city and Today, and a table of the hours in °C", () => {
    const md = hourlyToMarkdown(hours, {
      cityName: "Berlin",
      date: "2026-10-29",
      isToday: true,
      units: "metric",
    });
    expect(md).toBe(
      [
        "# Hourly forecast - Berlin - Today",
        "",
        "| Time | Condition | Temperature (°C) | Rain chance |",
        "| --- | --- | ---: | ---: |",
        "| 11:00 | Overcast | 13 | 10% |",
        "| 12:00 | Partly cloudy | 0 | - |",
        "| 13:00 | Light rain | 15 | 35% |",
        "",
      ].join("\n"),
    );
  });

  it("names the weekday and date for another day and converts to °F", () => {
    const md = hourlyToMarkdown(hours.slice(0, 1), {
      cityName: "Berlin",
      date: "2026-10-30",
      isToday: false,
      units: "imperial",
    });
    expect(md.split("\n")[0]).toBe("# Hourly forecast - Berlin - Fri 30 Oct");
    expect(md).toContain("| Time | Condition | Temperature (°F) | Rain chance |");
    expect(md).toContain("| 11:00 | Overcast | 56 | 10% |");
  });

  it("leaves the city out of the heading when it is unknown and escapes pipes", () => {
    const md = hourlyToMarkdown([], {
      cityName: "  ",
      date: "2026-10-29",
      isToday: true,
      units: "metric",
    });
    expect(md.split("\n")[0]).toBe("# Hourly forecast - Today");
    const piped = hourlyToMarkdown([], {
      cityName: "A|B",
      date: "2026-10-29",
      isToday: true,
      units: "metric",
    });
    expect(piped.split("\n")[0]).toBe("# Hourly forecast - A\\|B - Today");
  });

  it("labels the day", () => {
    expect(hourlyDayLabel("2026-10-29", true)).toBe("Today");
    expect(hourlyDayLabel("2026-10-30", false)).toBe("Fri 30 Oct");
  });
});
