import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "../App";
import { SHORTCUTS, isEditableTarget, resolveShortcut } from "../lib/shortcuts";

function renderApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <App debounceMs={0} />
    </QueryClientProvider>,
  );
}

describe("shortcuts helper", () => {
  it("lists /, U, and ? shortcuts", () => {
    expect(SHORTCUTS.map((s) => s.key)).toEqual(["/", "U", "?"]);
  });

  it("ignores keys while typing inside editable elements", () => {
    const input = document.createElement("input");
    const textarea = document.createElement("textarea");
    const select = document.createElement("select");
    const div = document.createElement("div");
    div.setAttribute("contenteditable", "true");

    expect(isEditableTarget(input)).toBe(true);
    expect(isEditableTarget(textarea)).toBe(true);
    expect(isEditableTarget(select)).toBe(true);
    expect(isEditableTarget(div)).toBe(true);
    expect(resolveShortcut({ key: "?", target: input })).toBeNull();
    expect(resolveShortcut({ key: "?", target: document.body })).toBe("toggle-help");
  });
});

describe("WeatherReact shortcuts dialog", () => {
  it("opens with ? and closes on Escape while returning focus", async () => {
    renderApp();
    const trigger = screen.getByRole("button", { name: "Keyboard shortcuts" });
    trigger.focus();

    fireEvent.keyDown(window, { key: "?" });
    expect(screen.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeInTheDocument();
    expect(screen.getByText("Focus city search")).toBeInTheDocument();
    expect(screen.getByText("Toggle °C / °F units")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Keyboard shortcuts" })).not.toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("does not open when typing ? in the city search input", () => {
    renderApp();
    const input = screen.getByRole("combobox");
    fireEvent.keyDown(input, { key: "?" });
    expect(screen.queryByRole("dialog", { name: "Keyboard shortcuts" })).not.toBeInTheDocument();
  });
});
