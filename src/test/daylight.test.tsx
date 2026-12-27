import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { daylightMinutes, formatDaylight } from "../lib/daylight";
import { createQueryClient } from "../lib/queryClient";
import { forecastBody, json, mockOpenMeteo } from "./fixtures";

afterEach(() => vi.unstubAllGlobals());

describe("daylightMinutes (WX-28)", () => {
  it("counts the minutes between sunrise and sunset on a normal day", () => {
    expect(daylightMinutes("2026-10-29T06:58", "2026-10-29T16:55")).toBe(9 * 60 + 57);
  });

  it("reads the strings as wall-clock times, also across midnight", () => {
    expect(daylightMinutes("2026-06-21T04:43:00", "2026-06-21T21:33:00")).toBe(16 * 60 + 50);
    expect(daylightMinutes("2026-12-21T23:00", "2026-12-22T01:30")).toBe(150);
  });

  it("returns null when either value is missing", () => {
    expect(daylightMinutes(null, "2026-10-29T16:55")).toBeNull();
    expect(daylightMinutes("2026-10-29T06:58", null)).toBeNull();
    expect(daylightMinutes(undefined, undefined)).toBeNull();
    expect(daylightMinutes("", "2026-10-29T16:55")).toBeNull();
  });

  it("returns null for unreadable values or a result that is not positive", () => {
    expect(daylightMinutes("soon", "2026-10-29T16:55")).toBeNull();
    expect(daylightMinutes("2026-10-29T06:58", "2026-10-29T06:58")).toBeNull();
    expect(daylightMinutes("2026-10-29T16:55", "2026-10-29T06:58")).toBeNull();
  });

  it("formats as h h mm min with two-digit minutes", () => {
    expect(formatDaylight(9 * 60 + 57)).toBe("9 h 57 min");
    expect(formatDaylight(10 * 60 + 5)).toBe("10 h 05 min");
  });
});

async function openBerlin() {
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <App debounceMs={10} />
    </QueryClientProvider>,
  );
  await user.type(screen.getByRole("combobox", { name: "Search for a city" }), "Berlin");
  await user.click(await screen.findByRole("option", { name: /Berlin, Berlin, Germany/ }));
  await screen.findByRole("region", { name: "Next 5 days" });
}

function fact(label: string): HTMLElement | null {
  const dt = within(screen.getByRole("region", { name: /Berlin/ }))
    .queryAllByText(label)
    .find((el) => el.tagName === "DT");
  return dt?.nextElementSibling instanceof HTMLElement ? dt.nextElementSibling : null;
}

describe("Daylight on the current card (WX-28)", () => {
  it("shows the daylight length between today's sunrise and sunset", async () => {
    mockOpenMeteo();
    await openBerlin();
    expect(fact("Daylight")).toHaveTextContent("9 h 57 min");
  });

  it("hides Daylight when today's sunset is missing", async () => {
    const body = forecastBody() as unknown as { daily: { sunset: (string | null)[] } };
    body.daily.sunset[0] = null;
    mockOpenMeteo({ forecast: () => json(body) });
    await openBerlin();
    expect(fact("Sunrise")).toHaveTextContent("06:58");
    expect(fact("Daylight")).toBeNull();
  });

  it("hides Daylight when the forecast has no sun times", async () => {
    const body = forecastBody() as unknown as { daily: Record<string, unknown> };
    delete body.daily.sunrise;
    delete body.daily.sunset;
    mockOpenMeteo({ forecast: () => json(body) });
    await openBerlin();
    expect(fact("Daylight")).toBeNull();
  });
});
