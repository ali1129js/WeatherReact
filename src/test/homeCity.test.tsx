import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { createQueryClient } from "../lib/queryClient";
import { KEYS, homeSchema, readStored } from "../lib/storage";
import { berlinRaw, forecastBody, geocodingBody, json, mockOpenMeteo } from "./fixtures";

const munichRaw = {
  id: 2867714,
  name: "Munich",
  latitude: 48.13743,
  longitude: 11.57549,
  country: "Germany",
  admin1: "Bavaria",
};

function renderApp() {
  const view = render(
    <QueryClientProvider client={createQueryClient(false)}>
      <App debounceMs={60} />
    </QueryClientProvider>,
  );
  return {
    ...view,
    remount: () => {
      view.unmount();
      window.history.replaceState(null, "", "/");
      return render(
        <QueryClientProvider client={createQueryClient(false)}>
          <App debounceMs={60} />
        </QueryClientProvider>,
      );
    },
  };
}

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("home city (WX-06)", () => {
  it("pins a searched city as Home, loads it first on next visit, and clears it", async () => {
    mockOpenMeteo({
      geocoding: (url) => {
        const q = url.searchParams.get("name");
        if (q === "Munich") return json(geocodingBody([munichRaw]));
        return json(geocodingBody([berlinRaw]));
      },
    });
    const user = userEvent.setup();
    const { remount } = renderApp();

    // Search and select Berlin, pin as Home
    const box = screen.getByRole("combobox", { name: "Search for a city" });
    await user.type(box, "Berlin");
    await user.click(await screen.findByRole("option", { name: /Berlin, Berlin, Germany/ }));
    expect(
      await screen.findByRole("heading", { level: 2, name: "Berlin, Berlin, Germany" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Set as home" }));
    expect(screen.getByRole("button", { name: "Clear home" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(readStored(KEYS.home, homeSchema, null)?.name).toBe("Berlin");

    // Search another city so recents[0] is Munich while Home stays Berlin
    await user.type(box, "Munich");
    await user.click(await screen.findByRole("option", { name: /Munich, Bavaria, Germany/ }));
    expect(
      await screen.findByRole("heading", { level: 2, name: "Munich, Bavaria, Germany" }),
    ).toBeInTheDocument();

    // Remount: Home city (Berlin) loads first instead of recents[0] (Munich)
    const second = remount();
    expect(
      await screen.findByRole("heading", { level: 2, name: "Berlin, Berlin, Germany" }),
    ).toBeInTheDocument();

    // Clear home pin
    await user.click(screen.getByRole("button", { name: "Clear home" }));
    expect(readStored(KEYS.home, homeSchema, null)).toBeNull();

    // Clear recents too and remount: starts blank
    localStorage.removeItem(KEYS.recents);
    second.unmount();
    window.history.replaceState(null, "", "/");
    renderApp();
    expect(screen.getByText("Search for a city to see its weather.")).toBeInTheDocument();
  });

  it("ignores corrupt home city storage via Zod validation", () => {
    mockOpenMeteo();
    localStorage.setItem(KEYS.home, JSON.stringify({ id: "bad", name: 123 }));
    expect(readStored(KEYS.home, homeSchema, null)).toBeNull();
    renderApp();
    expect(screen.getByText("Search for a city to see its weather.")).toBeInTheDocument();
  });

  it("shows an error when the saved home city fails to load, while search still works", async () => {
    const brokenHome = {
      id: 999999,
      name: "Atlantis",
      latitude: 0,
      longitude: 0,
      country: "Nowhere",
      admin1: null,
    };
    localStorage.setItem(KEYS.home, JSON.stringify(brokenHome));

    mockOpenMeteo({
      geocoding: () => json(geocodingBody([berlinRaw])),
      forecast: (url) => {
        if (url.searchParams.get("latitude") === "0") {
          return new Response("upstream error", { status: 500 });
        }
        return json(forecastBody());
      },
    });

    const user = userEvent.setup();
    renderApp();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The forecast for Atlantis could not be loaded.",
    );
    expect(screen.getByRole("button", { name: "Clear home" })).toBeInTheDocument();

    // Search still works cleanly
    const box = screen.getByRole("combobox", { name: "Search for a city" });
    await user.type(box, "Berlin");
    await user.click(await screen.findByRole("option", { name: /Berlin, Berlin, Germany/ }));
    expect(
      await screen.findByRole("heading", { level: 2, name: "Berlin, Berlin, Germany" }),
    ).toBeInTheDocument();
  });
});
