import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { createQueryClient } from "../lib/queryClient";
import { forecastBody, json, mockOpenMeteo } from "./fixtures";

afterEach(() => vi.unstubAllGlobals());

function renderApp() {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <App debounceMs={10} />
    </QueryClientProvider>,
  );
}

async function pickBerlin(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByRole("combobox", { name: "Search for a city" }), "Berlin");
  await user.click(await screen.findByRole("option", { name: /Berlin, Berlin, Germany/ }));
  await screen.findByRole("region", { name: "Next 5 days" });
}

describe("hourly strip (WX-04)", () => {
  it("shows today's upcoming hours and switches when selecting a forecast day", async () => {
    mockOpenMeteo();
    const user = userEvent.setup();
    renderApp();
    await pickBerlin(user);

    const hourly = screen.getByRole("region", { name: "Hourly — Today" });
    const tiles = within(hourly).getAllByRole("listitem");
    // Current time is 11:15, so 10:00 is skipped and 11:00, 12:00, 13:00 are shown.
    expect(tiles).toHaveLength(3);
    expect(within(tiles[0]!).getByText("11:00")).toBeInTheDocument();
    expect(within(tiles[0]!).getByText("10% rain")).toBeInTheDocument();
    expect(within(tiles[1]!).getByText("12:00")).toBeInTheDocument();
    expect(within(tiles[1]!).queryByText(/% rain/)).toBeNull();
    expect(within(tiles[2]!).getByText("13:00")).toBeInTheDocument();
    expect(within(tiles[2]!).getByText("35% rain")).toBeInTheDocument();

    // Select the first forecast day (Fri 30 Oct)
    const daysRegion = screen.getByRole("region", { name: "Next 5 days" });
    const fridayBtn = within(daysRegion).getAllByRole("button")[0]!;
    await user.click(fridayBtn);
    expect(fridayBtn).toHaveAttribute("aria-pressed", "true");

    const fridayHourly = screen.getByRole("region", { name: /Hourly — Fri 30 Oct/ });
    const fridayTiles = within(fridayHourly).getAllByRole("listitem");
    expect(fridayTiles).toHaveLength(2);
    expect(within(fridayTiles[0]!).getByText("09:00")).toBeInTheDocument();
    expect(within(fridayTiles[0]!).getByText("75% rain")).toBeInTheDocument();
    expect(within(fridayTiles[1]!).getByText("12:00")).toBeInTheDocument();
    expect(within(fridayTiles[1]!).getByText("85% rain")).toBeInTheDocument();

    // Return to Today
    await user.click(screen.getByRole("button", { name: "Back to Today" }));
    expect(screen.getByRole("region", { name: "Hourly — Today" })).toBeInTheDocument();
  });

  it("handles an older cached payload without an hourly block without crashing", async () => {
    const legacy: Partial<ReturnType<typeof forecastBody>> = forecastBody();
    delete legacy.hourly;
    mockOpenMeteo({ forecast: () => json(legacy) });
    const user = userEvent.setup();
    renderApp();
    await pickBerlin(user);

    expect(screen.queryByRole("region", { name: /^Hourly/ })).toBeNull();
    expect(
      within(screen.getByRole("region", { name: "Next 5 days" })).getAllByRole("listitem"),
    ).toHaveLength(5);
  });

  it("has no axe accessibility violations with the hourly strip rendered", async () => {
    mockOpenMeteo();
    const user = userEvent.setup();
    const { container } = renderApp();
    await pickBerlin(user);

    const results = await axe.run(container, {
      runOnly: ["wcag2a", "wcag2aa", "wcag21aa"],
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
