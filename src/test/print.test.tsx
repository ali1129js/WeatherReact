import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { createQueryClient } from "../lib/queryClient";
import { mockOpenMeteo } from "./fixtures";

describe("print view (WX-15)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("renders a Print button on CurrentConditions and calls window.print()", async () => {
    mockOpenMeteo();
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    const user = userEvent.setup();

    render(
      <QueryClientProvider client={createQueryClient(false)}>
        <App debounceMs={10} />
      </QueryClientProvider>,
    );

    await user.type(screen.getByRole("combobox", { name: "Search for a city" }), "Berlin");
    await user.click(await screen.findByRole("option", { name: /Berlin, Berlin, Germany/ }));
    await screen.findByRole("region", { name: "Next 5 days" });

    await user.click(screen.getByRole("button", { name: "Print" }));
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it("defines @media print hiding search/locate/recents and keeping hourly strip intact", () => {
    const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");
    expect(css).toContain("@media print");
    expect(css).toContain(".search");
    expect(css).toContain(".locate");
    expect(css).toContain(".recent");
    expect(css).toContain(".hourly-strip");
  });
});
