import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import type { Place } from "../api/schemas";
import { createQueryClient } from "../lib/queryClient";
import { KEYS, homeSchema, readStored, recentsSchema, removeRecent } from "../lib/storage";
import { berlinRaw, geocodingBody, json, mockOpenMeteo } from "./fixtures";

const place = (id: number, name = `City ${id}`): Place => ({
  id,
  name,
  latitude: 1,
  longitude: 2,
  country: "Germany",
  admin1: null,
});

const munichRaw = {
  id: 2867714,
  name: "Munich",
  latitude: 48.13743,
  longitude: 11.57549,
  country: "Germany",
  admin1: "Bavaria",
};
const hamburgRaw = {
  id: 2911298,
  name: "Hamburg",
  latitude: 53.55073,
  longitude: 9.99302,
  country: "Germany",
  admin1: "Hamburg",
};

describe("removeRecent (WX-23)", () => {
  it("removes only the place with the given id and keeps the order", () => {
    const list = [place(1), place(2), place(3)];
    expect(removeRecent(list, 2).map((p) => p.id)).toEqual([1, 3]);
    expect(list.map((p) => p.id)).toEqual([1, 2, 3]);
  });

  it("returns the same places when the id is not in the list, and an empty list stays empty", () => {
    expect(removeRecent([place(1), place(2)], 9).map((p) => p.id)).toEqual([1, 2]);
    expect(removeRecent([], 1)).toEqual([]);
  });
});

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

function chipNames(): string[] {
  const recent = screen.getByRole("region", { name: "Recent cities" });
  return within(recent)
    .getAllByRole("listitem")
    .map((li) => within(li).getAllByRole("button")[0]?.textContent ?? "");
}

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("Remove one recent city (WX-23)", () => {
  async function seedThree(user: ReturnType<typeof userEvent.setup>) {
    mockOpenMeteo({
      geocoding: (url) => {
        const q = url.searchParams.get("name");
        if (q === "Munich") return json(geocodingBody([munichRaw]));
        if (q === "Hamburg") return json(geocodingBody([hamburgRaw]));
        return json(geocodingBody([berlinRaw]));
      },
    });
    renderApp();
    await search(user, "Berlin", /Berlin, Berlin, Germany/);
    await screen.findByRole("heading", { level: 2, name: "Berlin, Berlin, Germany" });
    await user.click(screen.getByRole("button", { name: "Set as home" }));
    await search(user, "Munich", /Munich, Bavaria, Germany/);
    await screen.findByRole("heading", { level: 2, name: "Munich, Bavaria, Germany" });
    await search(user, "Hamburg", /Hamburg, Hamburg, Germany/);
    await screen.findByRole("heading", { level: 2, name: "Hamburg, Hamburg, Germany" });
  }

  it("gives each chip a remove button named after its city", async () => {
    const user = userEvent.setup();
    await seedThree(user);
    const recent = screen.getByRole("region", { name: "Recent cities" });
    for (const city of ["Hamburg", "Munich", "Berlin"]) {
      expect(
        within(recent).getByRole("button", { name: `Remove ${city} from recent cities` }),
      ).toBeInTheDocument();
    }
  });

  it("removes only that city, keeps the selected and home city, and focuses the next chip", async () => {
    const user = userEvent.setup();
    await seedThree(user);
    expect(chipNames().map((t) => t.replace(/(Germany|Home)/g, ""))).toEqual([
      "Hamburg",
      "Munich",
      "Berlin",
    ]);

    await user.click(screen.getByRole("button", { name: "Remove Munich from recent cities" }));

    expect(readStored(KEYS.recents, recentsSchema, []).map((p) => p.name)).toEqual([
      "Hamburg",
      "Berlin",
    ]);
    expect(screen.queryByRole("button", { name: "Remove Munich from recent cities" })).toBeNull();
    // Hamburg was on screen and stays on screen.
    expect(
      screen.getByRole("heading", { level: 2, name: "Hamburg, Hamburg, Germany" }),
    ).toBeInTheDocument();
    expect(readStored(KEYS.home, homeSchema, null)?.name).toBe("Berlin");
    await waitFor(() =>
      expect(document.activeElement).toBe(
        within(screen.getByRole("region", { name: "Recent cities" })).getByRole("button", {
          name: /^Berlin/,
        }),
      ),
    );
  });

  it("keeps the home city saved when it is removed from recent cities", async () => {
    const user = userEvent.setup();
    await seedThree(user);
    await user.click(screen.getByRole("button", { name: "Remove Berlin from recent cities" }));
    expect(readStored(KEYS.recents, recentsSchema, []).map((p) => p.name)).toEqual([
      "Hamburg",
      "Munich",
    ]);
    expect(readStored(KEYS.home, homeSchema, null)?.name).toBe("Berlin");
    // Berlin was the last chip, so focus goes to the Recent cities heading.
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Recent cities" })),
    );
  });

  it("hides the section when the last recent city is removed and moves focus to the search box", async () => {
    mockOpenMeteo();
    const user = userEvent.setup();
    renderApp();
    await search(user, "Berlin", /Berlin, Berlin, Germany/);
    await screen.findByRole("heading", { level: 2, name: "Berlin, Berlin, Germany" });
    await user.click(screen.getByRole("button", { name: "Remove Berlin from recent cities" }));
    expect(screen.queryByRole("region", { name: "Recent cities" })).toBeNull();
    expect(readStored(KEYS.recents, recentsSchema, [])).toEqual([]);
    expect(
      screen.getByRole("heading", { level: 2, name: "Berlin, Berlin, Germany" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("combobox", { name: "Search for a city" }),
      ),
    );
  });
});
