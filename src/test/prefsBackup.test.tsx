import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { parsePrefsBackup, serializePrefsBackup } from "../lib/prefsBackup";
import { KEYS } from "../lib/storage";
import { berlinRaw as berlin, bernRaw as munich } from "./fixtures";

function renderApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <App debounceMs={0} />
    </QueryClientProvider>,
  );
}

describe("prefsBackup (WX-16)", () => {
  it("round-trips a v1 preferences backup", () => {
    const raw = serializePrefsBackup({
      home: berlin,
      recents: [berlin, munich],
      unit: "imperial",
    });
    const parsed = parsePrefsBackup(raw);
    expect(parsed).toEqual({
      ok: true,
      migrated: false,
      data: {
        version: 1,
        home: berlin,
        recents: [berlin, munich],
        unit: "imperial",
      },
    });
  });

  it("migrates legacy v0 / unversioned backups without wiping valid fields", () => {
    const legacy = JSON.stringify({
      version: 0,
      home: munich,
      recents: [munich, berlin],
      units: "imperial",
    });
    const parsed = parsePrefsBackup(legacy);
    expect(parsed).toEqual({
      ok: true,
      migrated: true,
      data: {
        version: 1,
        home: munich,
        recents: [munich, berlin],
        unit: "imperial",
      },
    });
  });

  it("rejects malformed JSON, unsupported versions, and invalid payloads", () => {
    expect(parsePrefsBackup("{not json")).toEqual({ ok: false, error: "File is not valid JSON." });
    expect(parsePrefsBackup("[]")).toEqual({ ok: false, error: "Backup must be a JSON object." });
    expect(
      parsePrefsBackup(JSON.stringify({ version: 2, home: null, recents: [], unit: "metric" })),
    ).toEqual({
      ok: false,
      error: "Unsupported backup version: 2.",
    });
    expect(
      parsePrefsBackup(JSON.stringify({ version: 1, home: "bad", recents: [], unit: "metric" })),
    ).toEqual({
      ok: false,
      error: "Backup fields are invalid.",
    });
  });

  it("imports valid backup in App and preserves existing state on malformed file", async () => {
    localStorage.setItem(KEYS.units, JSON.stringify("metric"));
    localStorage.setItem(KEYS.recents, JSON.stringify([berlin]));
    const createUrl = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:prefs");
    const revokeUrl = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

    renderApp();

    fireEvent.click(screen.getByRole("button", { name: "Export prefs" }));
    expect(createUrl).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Preferences exported.")).toBeInTheDocument();

    const input = screen.getByLabelText("Import preferences file");
    const badFile = new File(["{bad"], "bad.json", { type: "application/json" });
    fireEvent.change(input, { target: { files: [badFile] } });

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/Import failed/i);
    });
    expect(JSON.parse(localStorage.getItem(KEYS.units) ?? '""')).toBe("metric");

    const goodJson = serializePrefsBackup({
      home: munich,
      recents: [munich],
      unit: "imperial",
    });
    const goodFile = new File([goodJson], "prefs.json", { type: "application/json" });
    fireEvent.change(input, { target: { files: [goodFile] } });

    await waitFor(() => {
      expect(screen.getByText("Preferences imported.")).toBeInTheDocument();
    });
    expect(JSON.parse(localStorage.getItem(KEYS.units) ?? '""')).toBe("imperial");
    expect(JSON.parse(localStorage.getItem(KEYS.home) ?? "null")).toMatchObject({ name: "Bern" });

    createUrl.mockRestore();
    revokeUrl.mockRestore();
  });
});
