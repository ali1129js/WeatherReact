import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Forecast, Place } from "../api/schemas";
import { CurrentConditions } from "../components/CurrentConditions";
import { localTime } from "../lib/localTime";

const winter = new Date("2026-12-27T13:05:00Z");

describe("localTime (WX-31)", () => {
  it("formats the city's current date and 24-hour time", () => {
    expect(localTime(winter, "Europe/Berlin", "Europe/Berlin")).toEqual({
      time: "Sun, 27 Dec, 14:05",
      timeZone: "Europe/Berlin",
      difference: "Same time as you",
    });
    expect(localTime(new Date("2026-12-27T23:05:00Z"), "Asia/Tokyo", "UTC")?.time).toBe(
      "Mon, 28 Dec, 08:05",
    );
  });

  it("describes whole hours ahead and behind", () => {
    expect(localTime(winter, "Europe/Paris", "Europe/London")?.difference).toBe(
      "1 hour ahead of you",
    );
    expect(localTime(winter, "Asia/Tokyo", "Europe/Berlin")?.difference).toBe(
      "8 hours ahead of you",
    );
    expect(localTime(winter, "Europe/London", "Europe/Berlin")?.difference).toBe(
      "1 hour behind you",
    );
    expect(localTime(winter, "America/New_York", "Europe/Berlin")?.difference).toBe(
      "6 hours behind you",
    );
  });

  it("describes fractional offsets", () => {
    expect(localTime(winter, "Asia/Kolkata", "UTC")?.difference).toBe("5 h 30 min ahead of you");
    expect(localTime(winter, "UTC", "Asia/Kathmandu")?.difference).toBe("5 h 45 min behind you");
    expect(localTime(winter, "Asia/Kolkata", "Asia/Karachi")?.difference).toBe(
      "30 min ahead of you",
    );
    expect(localTime(winter, "Asia/Karachi", "Asia/Kolkata")?.difference).toBe("30 min behind you");
  });

  it("uses the daylight saving offsets at the current instant", () => {
    // The US changes clocks on 14 March 2027, Europe on 28 March 2027.
    const before = new Date("2027-03-10T12:00:00Z");
    const between = new Date("2027-03-20T12:00:00Z");
    const summer = new Date("2027-07-20T12:00:00Z");
    expect(localTime(before, "America/New_York", "Europe/Berlin")?.difference).toBe(
      "6 hours behind you",
    );
    expect(localTime(between, "America/New_York", "Europe/Berlin")?.difference).toBe(
      "5 hours behind you",
    );
    expect(localTime(summer, "America/New_York", "Europe/Berlin")?.difference).toBe(
      "6 hours behind you",
    );
    expect(localTime(summer, "Asia/Tokyo", "Europe/Berlin")?.difference).toBe(
      "7 hours ahead of you",
    );
    expect(
      localTime(new Date("2027-03-28T00:59:00Z"), "Europe/Berlin", "Europe/Berlin")?.time,
    ).toBe("Sun, 28 Mar, 01:59");
    expect(
      localTime(new Date("2027-03-28T01:00:00Z"), "Europe/Berlin", "Europe/Berlin")?.time,
    ).toBe("Sun, 28 Mar, 03:00");
  });

  it("returns null for an unrecognised time zone", () => {
    expect(localTime(winter, "Mars/Olympus", "UTC")).toBeNull();
    expect(localTime(winter, "", "UTC")).toBeNull();
  });
});

const PLACE: Place = {
  id: 1,
  name: "Tokyo",
  admin1: "Tokyo",
  country: "Japan",
  latitude: 35.68,
  longitude: 139.69,
};

const FORECAST: Forecast = {
  timezone: "Asia/Tokyo",
  current: {
    time: "2026-12-27T21:00",
    temperatureC: 10,
    feelsLikeC: 8,
    humidity: 70,
    windKmh: 15,
    weatherCode: 0,
    isDay: false,
  },
  hourly: [],
  days: [],
};

describe("CurrentConditions local time (WX-31)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(winter);
    const original = Intl.DateTimeFormat.prototype.resolvedOptions;
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(function (
      this: Intl.DateTimeFormat,
    ) {
      return { ...original.call(this), timeZone: "Europe/Berlin" };
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(document, "visibilityState");
  });

  const fact = () => screen.queryByText("Local time")?.parentElement ?? null;

  it("renders below the place header and before the weather, without fetching", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(
      <CurrentConditions place={PLACE} forecast={FORECAST} units="metric" />,
    );
    const el = fact();
    expect(el).toHaveTextContent("Local timeSun, 27 Dec, 22:05 (Asia/Tokyo), 8 hours ahead of you");
    expect(el?.previousElementSibling).toBe(container.querySelector(".current-header"));
    expect(el?.nextElementSibling).toBe(container.querySelector(".current-main"));
    expect(el?.getAttribute("aria-live")).toBeNull();
    expect(el?.getAttribute("role")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("updates every 15 seconds and when the page becomes visible, and clears its timer", () => {
    const remove = vi.spyOn(document, "removeEventListener");
    const { unmount } = render(
      <CurrentConditions place={PLACE} forecast={FORECAST} units="metric" />,
    );
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(fact()).toHaveTextContent("Sun, 27 Dec, 22:06");

    vi.setSystemTime(new Date("2026-12-27T14:30:00Z"));
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    fireEvent(document, new Event("visibilitychange"));
    expect(fact()).toHaveTextContent("Sun, 27 Dec, 22:06");

    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    fireEvent(document, new Event("visibilitychange"));
    expect(fact()).toHaveTextContent("Sun, 27 Dec, 23:30");

    expect(vi.getTimerCount()).toBeGreaterThan(0);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    expect(remove).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
  });

  it("switches cities and keeps the current time when another day is selected", () => {
    const { rerender } = render(
      <CurrentConditions place={PLACE} forecast={FORECAST} units="metric" />,
    );
    rerender(
      <CurrentConditions
        place={{ ...PLACE, id: 2, name: "New York" }}
        forecast={{ ...FORECAST, timezone: "America/New_York" }}
        units="metric"
        selectedDate="2026-12-30"
      />,
    );
    expect(fact()).toHaveTextContent("Sun, 27 Dec, 08:05 (America/New_York), 6 hours behind you");
    expect(fact()).not.toHaveTextContent("Asia/Tokyo");
  });

  it("hides only the local time for an invalid time zone", () => {
    render(
      <CurrentConditions
        place={PLACE}
        forecast={{ ...FORECAST, timezone: "Mars/Olympus" }}
        units="metric"
      />,
    );
    expect(screen.queryByText("Local time")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Tokyo");
    expect(screen.getByText("Humidity")).toBeInTheDocument();
  });
});
