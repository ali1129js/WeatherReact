import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "../App";
import { createQueryClient } from "../lib/queryClient";

function renderApp() {
  const client = createQueryClient(false);
  return render(
    <QueryClientProvider client={client}>
      <App debounceMs={60} />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  localStorage.clear();
});

describe("global keyboard shortcuts (WX-11)", () => {
  it("focuses the city search input when pressing /", async () => {
    const user = userEvent.setup();
    renderApp();

    const search = screen.getByRole("combobox", { name: "Search for a city" });
    expect(search).not.toHaveFocus();
    expect(search).toHaveAttribute("aria-keyshortcuts", "/");

    await user.keyboard("/");
    expect(search).toHaveFocus();
  });

  it("toggles between Celsius and Fahrenheit when pressing u or U", async () => {
    const user = userEvent.setup();
    renderApp();

    const celsius = screen.getByRole("button", { name: "Celsius" });
    const fahrenheit = screen.getByRole("button", { name: "Fahrenheit" });
    expect(celsius).toHaveAttribute("aria-pressed", "true");
    expect(fahrenheit).toHaveAttribute("aria-pressed", "false");

    await user.keyboard("u");
    expect(celsius).toHaveAttribute("aria-pressed", "false");
    expect(fahrenheit).toHaveAttribute("aria-pressed", "true");

    await user.keyboard("U");
    expect(celsius).toHaveAttribute("aria-pressed", "true");
    expect(fahrenheit).toHaveAttribute("aria-pressed", "false");
  });

  it("ignores shortcuts while typing in inputs, textareas, selects, or contentEditable", async () => {
    const user = userEvent.setup();
    const { container } = renderApp();

    const search = screen.getByRole("combobox", { name: "Search for a city" });
    const celsius = screen.getByRole("button", { name: "Celsius" });

    // Typing inside the search input must not toggle units
    await user.click(search);
    await user.keyboard("u/");
    expect(search).toHaveValue("u/");
    expect(celsius).toHaveAttribute("aria-pressed", "true");

    // Typing inside a textarea, select, and contentEditable must not steal focus or toggle units
    const textarea = document.createElement("textarea");
    const select = document.createElement("select");
    const editable = document.createElement("div");
    editable.setAttribute("contenteditable", "true");
    editable.tabIndex = 0;
    container.append(textarea, select, editable);

    textarea.focus();
    await user.keyboard("/u");
    expect(search).not.toHaveFocus();
    expect(celsius).toHaveAttribute("aria-pressed", "true");

    select.focus();
    await user.keyboard("/u");
    expect(search).not.toHaveFocus();
    expect(celsius).toHaveAttribute("aria-pressed", "true");

    editable.focus();
    await user.keyboard("/u");
    expect(search).not.toHaveFocus();
    expect(celsius).toHaveAttribute("aria-pressed", "true");
  });

  it("ignores shortcuts when modifier keys are held", async () => {
    const user = userEvent.setup();
    renderApp();

    const search = screen.getByRole("combobox", { name: "Search for a city" });
    const celsius = screen.getByRole("button", { name: "Celsius" });

    await user.keyboard("{Control>}/{/Control}");
    await user.keyboard("{Alt>}/{/Alt}");
    await user.keyboard("{Meta>}/{/Meta}");
    expect(search).not.toHaveFocus();

    await user.keyboard("{Control>}u{/Control}");
    await user.keyboard("{Alt>}u{/Alt}");
    await user.keyboard("{Meta>}u{/Meta}");
    expect(celsius).toHaveAttribute("aria-pressed", "true");
  });
});
