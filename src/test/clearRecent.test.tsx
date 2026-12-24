import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { createQueryClient } from "../lib/queryClient";
import { KEYS, homeSchema, readStored, recentsSchema } from "../lib/storage";
import { berlinRaw, geocodingBody, json, mockOpenMeteo } from "./fixtures";

const munichRaw = {
  id: 2867714,
  name: "Munich",
  latitude: 48.13743,
  longitude: 11.57549,
  country: "Germany",
  admin1: "Bavaria",
};

function renderApp() {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <App debounceMs={60} />
    </QueryClientProvider>,
  );
}

async function search(user: ReturnType<typeof userEvent.setup>, query: string, option: RegExp) {
  const box = screen.getByRole("combobox", { name: "Search for a city" });
  await user.type(box, query);
  await user.click(await screen.findByRole("option", { name: option }));
}

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("Clear recent cities (WX-22)", () => {
  it("shows no Clear recent button while there are no recent cities", () => {
    mockOpenMeteo();
    renderApp();
    expect(screen.queryByRole("button", { name: "Clear recent" })).toBeNull();
  });

  it("empties the saved recent list and keeps the home city", async () => {
    mockOpenMeteo({
      geocoding: (url) => {
        const q = url.searchParams.get("name");
        if (q === "Munich") return json(geocodingBody([munichRaw]));
        return json(geocodingBody([berlinRaw]));
      },
    });
    const user = userEvent.setup();
    renderApp();

    await search(user, "Berlin", /Berlin, Berlin, Germany/);
    await screen.findByRole("heading", { level: 2, name: "Berlin, Berlin, Germany" });
    await user.click(screen.getByRole("button", { name: "Set as home" }));
    await search(user, "Munich", /Munich, Bavaria, Germany/);
    await screen.findByRole("heading", { level: 2, name: "Munich, Bavaria, Germany" });

    const recent = screen.getByRole("region", { name: "Recent cities" });
    expect(within(recent).getAllByRole("listitem")).toHaveLength(2);
    expect(readStored(KEYS.recents, recentsSchema, [])).toHaveLength(2);

    await user.click(within(recent).getByRole("button", { name: "Clear recent" }));

    expect(screen.queryByRole("region", { name: "Recent cities" })).toBeNull();
    expect(readStored(KEYS.recents, recentsSchema, [])).toEqual([]);
    expect(readStored(KEYS.home, homeSchema, null)?.name).toBe("Berlin");
    // The city on screen stays, and the home city is still pinned.
    expect(
      screen.getByRole("heading", { level: 2, name: "Munich, Bavaria, Germany" }),
    ).toBeInTheDocument();
  });
});
