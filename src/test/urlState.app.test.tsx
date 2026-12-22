import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { createQueryClient } from "../lib/queryClient";
import { berlinRaw, forecastBody, geocodingBody } from "./fixtures";

function renderApp() {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <App debounceMs={0} />
    </QueryClientProvider>,
  );
}

describe("URL state sync in App", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  it("hydrates city and unit from ?city=&unit= and updates URL on unit toggle", async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, "", "/?city=Berlin&unit=imperial");

    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes("geocoding-api.open-meteo.com")) {
        return Promise.resolve(
          new Response(JSON.stringify(geocodingBody([berlinRaw])), { status: 200 }),
        );
      }
      return Promise.resolve(new Response(JSON.stringify(forecastBody()), { status: 200 }));
    });

    const replaceSpy = vi.spyOn(window.history, "replaceState");
    renderApp();

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Berlin/i })).toBeInTheDocument();
    });
    expect(window.location.search).toContain("city=Berlin");
    expect(window.location.search).toContain("unit=imperial");

    await user.click(screen.getByRole("button", { name: "Celsius" }));

    await waitFor(() => {
      expect(window.location.search).toContain("unit=metric");
    });
    expect(replaceSpy).toHaveBeenCalled();
  });
});
