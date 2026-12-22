import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { createQueryClient } from "../lib/queryClient";
import { forecastBody, json, mockOpenMeteo } from "./fixtures";

afterEach(() => vi.unstubAllGlobals());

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
  return user;
}

function fact(label: string): HTMLElement | null {
  const dt = within(screen.getByRole("region", { name: /Berlin/ }))
    .queryAllByText(label)
    .find((el) => el.tagName === "DT");
  return dt?.nextElementSibling instanceof HTMLElement ? dt.nextElementSibling : null;
}

describe("current card precipitation and sun times (WX-05)", () => {
  it("shows today's precipitation chance and amount plus sunrise and sunset", async () => {
    mockOpenMeteo();
    await openBerlin();
    expect(fact("Precipitation")).toHaveTextContent("10% chance, 0.4 mm");
    expect(fact("Sunrise")).toHaveTextContent("06:58");
    expect(fact("Sunset")).toHaveTextContent("16:55");
  });

  it("switches the amount to inches with the unit toggle", async () => {
    mockOpenMeteo();
    const user = await openBerlin();
    await user.click(screen.getByRole("button", { name: "Fahrenheit" }));
    expect(fact("Precipitation")).toHaveTextContent("10% chance, 0.02 in");
  });

  it("hides the rows when the payload has no such fields", async () => {
    const body = forecastBody() as unknown as { daily: Record<string, unknown> };
    delete body.daily.precipitation_sum;
    delete body.daily.sunrise;
    delete body.daily.sunset;
    body.daily.precipitation_probability_max = [null, 80, 65, 40, null, 90];
    mockOpenMeteo({ forecast: () => json(body) });
    await openBerlin();
    expect(fact("Precipitation")).toBeNull();
    expect(fact("Sunrise")).toBeNull();
    expect(fact("Sunset")).toBeNull();
  });
});
