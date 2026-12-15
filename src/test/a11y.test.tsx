import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { createQueryClient } from "../lib/queryClient";
import { json, mockOpenMeteo } from "./fixtures";

function renderApp() {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <App debounceMs={60} />
    </QueryClientProvider>,
  );
}

const searchBox = () => screen.getByRole("combobox", { name: "Search for a city" });

afterEach(() => vi.unstubAllGlobals());

// jsdom has no layout, so colour contrast cannot be judged here. Every other rule of these tags
// runs, and no rule is switched off to make the test pass.
const OPTIONS: axe.RunOptions = {
  runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
  rules: { "color-contrast": { enabled: false } },
};

async function violations(): Promise<string[]> {
  const results = await axe.run(document.body, OPTIONS);
  return results.violations.map(
    (v) => v.id + " (" + v.impact + "): " + v.nodes.map((n) => n.target.join(" ")).join(" | "),
  );
}

describe("axe: search, results and the forecast (WX-09)", () => {
  it("finds no violations on the start page", async () => {
    mockOpenMeteo();
    renderApp();
    expect(screen.getByText("Search for a city to see its weather.")).toBeInTheDocument();
    expect(await violations()).toEqual([]);
  });

  it("finds no violations on the search results list", async () => {
    mockOpenMeteo();
    const user = userEvent.setup();
    renderApp();
    await user.type(searchBox(), "Berlin");
    expect(
      await screen.findByRole("option", { name: /Berlin, Berlin, Germany/ }),
    ).toBeInTheDocument();
    expect(await violations()).toEqual([]);
  });

  it("finds no violations on the forecast for a picked city", async () => {
    mockOpenMeteo();
    const user = userEvent.setup();
    renderApp();
    await user.type(searchBox(), "Berlin");
    await user.click(await screen.findByRole("option", { name: /Berlin, Berlin, Germany/ }));
    expect(await screen.findByRole("region", { name: "Next 5 days" })).toBeInTheDocument();
    expect(await violations()).toEqual([]);
  });

  it("finds no violations with a search error", async () => {
    mockOpenMeteo({ geocoding: () => json({}, 500) });
    const user = userEvent.setup();
    renderApp();
    await user.type(searchBox(), "Berlin");
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not search for cities");
    expect(await violations()).toEqual([]);
  });
});
