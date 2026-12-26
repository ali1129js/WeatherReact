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

const currentCard = () => screen.getByRole("region", { name: /Berlin/ });

function updated(): string | null | undefined {
  const dt = within(currentCard())
    .queryAllByText("Updated")
    .find((el) => el.tagName === "DT");
  return dt?.nextElementSibling?.textContent;
}

function withTime(time: string, temperature: number) {
  const body = forecastBody() as unknown as { current: { time: string; temperature_2m: number } };
  body.current.time = time;
  body.current.temperature_2m = temperature;
  return body;
}

describe("Refresh button for the forecast (WX-27)", () => {
  it("shows the updated time from the current conditions", async () => {
    mockOpenMeteo();
    await openBerlin();
    expect(updated()).toBe("11:15");
    expect(screen.getByRole("button", { name: "Refresh" })).toBeEnabled();
  });

  it("refetches and shows the new data, with Refreshing... while it loads", async () => {
    let calls = 0;
    let release: (() => void) | undefined;
    mockOpenMeteo({
      forecast: () => {
        calls += 1;
        if (calls === 1) return json(withTime("2026-10-29T11:15", 12));
        return new Promise<Response>((resolve) => {
          release = () => resolve(json(withTime("2026-10-29T12:30", 15)));
        });
      },
    });
    const user = await openBerlin();
    expect(calls).toBe(1);
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    const busy = await screen.findByRole("button", { name: "Refreshing..." });
    expect(busy).toBeDisabled();
    // The old data stays on screen while refetching.
    expect(updated()).toBe("11:15");
    expect(screen.getByRole("region", { name: "Next 5 days" })).toBeInTheDocument();
    release?.();
    await screen.findByRole("button", { name: "Refresh" });
    expect(calls).toBe(2);
    expect(updated()).toBe("12:30");
    expect(screen.getByRole("button", { name: "Refresh" })).toBeEnabled();
  });

  it("keeps the old data and shows a polite note when the refresh fails", async () => {
    let calls = 0;
    mockOpenMeteo({
      forecast: () => {
        calls += 1;
        return calls === 1 ? json(forecastBody()) : json({ error: true }, 500);
      },
    });
    const user = await openBerlin();
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    const note = await screen.findByText("The refresh failed. Showing the last loaded forecast.");
    expect(note).toHaveAttribute("aria-live", "polite");
    expect(calls).toBe(2);
    expect(updated()).toBe("11:15");
    expect(screen.getByRole("region", { name: "Next 5 days" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "Refresh" })).toBeEnabled();
  });
});
