import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { createQueryClient } from "../lib/queryClient";
import { KEYS } from "../lib/storage";
import { berlinRaw, bernRaw, geocodingBody, json, mockOpenMeteo } from "./fixtures";

function renderApp(city: string) {
  window.history.replaceState(null, "", "/?city=" + encodeURIComponent(city));
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <App debounceMs={0} />
    </QueryClientProvider>,
  );
}

function saved() {
  return [KEYS.home, KEYS.recents, KEYS.units].map((k) => localStorage.getItem(k));
}

function saveCities() {
  localStorage.setItem(KEYS.home, JSON.stringify(berlinRaw));
  localStorage.setItem(KEYS.recents, JSON.stringify([bernRaw]));
  localStorage.setItem(KEYS.units, JSON.stringify("metric"));
}

const urlCity = () => new URLSearchParams(window.location.search).get("city");

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("WX-30 city links that cannot be opened", () => {
  it("explains an unknown city and shows the home city without changing saved data", async () => {
    saveCities();
    const before = saved();
    mockOpenMeteo({ geocoding: () => json(geocodingBody([])) });
    renderApp("Atlantis");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      'Could not find the city "Atlantis" from this link. Search for another city.',
    );
    expect(within(alert).queryByRole("button", { name: "Try again" })).toBeNull();
    expect(
      await screen.findByRole("heading", { level: 2, name: "Berlin, Berlin, Germany" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(urlCity()).toBe("Atlantis")); // WX-33: a failed link keeps its parameters
    expect(saved()).toEqual(before);
  });

  it("keeps the empty message when nothing is saved and renders the city as text", async () => {
    mockOpenMeteo({ geocoding: () => json(geocodingBody([])) });
    renderApp("<b>Atlantis</b>");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent('Could not find the city "<b>Atlantis</b>" from this link.');
    expect(alert.querySelector("b")).toBeNull();
    expect(screen.getByText("Search for a city to see its weather.")).toBeInTheDocument();
    await waitFor(() => expect(urlCity()).toBe("<b>Atlantis</b>")); // WX-33: a failed link keeps its parameters
  });

  it("falls back to the most recent city and opens the linked city after a retry", async () => {
    const user = userEvent.setup();
    localStorage.setItem(KEYS.recents, JSON.stringify([bernRaw]));
    let calls = 0;
    let release: (() => void) | undefined;
    const queries: (string | null)[] = [];
    mockOpenMeteo({
      geocoding: async (url) => {
        calls += 1;
        queries.push(url.searchParams.get("name"));
        if (calls === 1) return json({}, 500);
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return json(geocodingBody([berlinRaw]));
      },
    });
    renderApp("Berlin");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent('Could not look up the city "Berlin" from this link.');
    expect(
      await screen.findByRole("heading", { level: 2, name: "Bern, Bern, Switzerland" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(urlCity()).toBe("Berlin")); // WX-33: a failed link keeps its parameters

    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    await waitFor(() =>
      expect(within(alert).getByRole("button", { name: "Try again" })).toBeDisabled(),
    );
    await waitFor(() => expect(release).toBeDefined());
    release!();
    expect(
      await screen.findByRole("heading", { level: 2, name: "Berlin, Berlin, Germany" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() => expect(urlCity()).toBe("Berlin"));
    expect(queries).toEqual(["Berlin", "Berlin"]);
  });

  it("keeps the alert and fallback when a retry fails", async () => {
    const user = userEvent.setup();
    saveCities();
    const before = saved();
    let calls = 0;
    mockOpenMeteo({
      geocoding: () => {
        calls += 1;
        return json({}, 500);
      },
    });
    renderApp("Atlantis");
    const alert = await screen.findByRole("alert");
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(calls).toBe(2));
    await waitFor(() =>
      expect(
        within(screen.getByRole("alert")).getByRole("button", { name: "Try again" }),
      ).toBeEnabled(),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      'Could not look up the city "Atlantis" from this link.',
    );
    expect(urlCity()).toBe("Atlantis"); // WX-33: a failed link keeps its parameters
    expect(saved()).toEqual(before);
  });

  it("dismisses the alert and keeps the fallback city", async () => {
    const user = userEvent.setup();
    saveCities();
    mockOpenMeteo({ geocoding: () => json(geocodingBody([])) });
    renderApp("Atlantis");
    const alert = await screen.findByRole("alert");
    await user.click(within(alert).getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(
      await screen.findByRole("heading", { level: 2, name: "Berlin, Berlin, Germany" }),
    ).toBeInTheDocument();
    expect(urlCity()).toBe("Berlin");
  });

  it("removes the alert when another city is chosen and ignores a late retry", async () => {
    const user = userEvent.setup();
    saveCities();
    let calls = 0;
    let release: (() => void) | undefined;
    mockOpenMeteo({
      geocoding: async () => {
        calls += 1;
        if (calls === 1) return json({}, 500);
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return json(geocodingBody([berlinRaw]));
      },
    });
    renderApp("Atlantis");
    const alert = await screen.findByRole("alert");
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(release).toBeDefined());
    const recent = screen.getByRole("button", { name: /^Bern/ });
    await user.click(recent);
    expect(screen.queryByRole("alert")).toBeNull();
    release!();
    expect(
      await screen.findByRole("heading", { level: 2, name: "Bern, Bern, Switzerland" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(urlCity()).toBe("Bern"));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
