import { useEffect, useRef, useState } from "react";
import { searchPlaces } from "./api/openMeteo";
import type { Place } from "./api/schemas";
import { CurrentConditions } from "./components/CurrentConditions";
import { ForecastList, FORECAST_LENGTH } from "./components/ForecastList";
import { WeekSummary } from "./components/WeekSummary";
import { HourlyStrip } from "./components/HourlyStrip";
import { DayNotices } from "./components/DayNotices";
import { LocateButton } from "./components/LocateButton";
import { RecentCities } from "./components/RecentCities";
import { SearchBox } from "./components/SearchBox";
import { UnitToggle } from "./components/UnitToggle";
import { useForecast } from "./hooks/useForecast";
import { useOnlineStatus } from "./hooks/useOnlineStatus";
import { useStoredState } from "./hooks/useStoredState";
import {
  DEFAULT_MOTION,
  DEFAULT_UNITS,
  KEYS,
  addRecent,
  homeSchema,
  motionSchema,
  recentsSchema,
  removeRecent,
  themeSchema,
  unitsSchema,
} from "./lib/storage";
import type { MotionName, ThemeName } from "./lib/storage";
import { downloadPrefsBackup, parsePrefsBackup } from "./lib/prefsBackup";
import { SHORTCUTS, resolveShortcut } from "./lib/shortcuts";
import { LOCATION_PLACE_ID } from "./lib/geolocation";
import { parseUrlState, syncUrlState } from "./lib/urlState";
import { MotionToggle } from "./theme/MotionToggle";
import { ThemeSwitcher } from "./theme/ThemeSwitcher";
import { applyTheme, preferredTheme } from "./theme/themes";

export interface AppProps {
  /** Search debounce in ms; tests shorten it. */
  debounceMs?: number;
}

export function App({ debounceMs }: AppProps) {
  const [theme, setTheme] = useStoredState<ThemeName>(KEYS.theme, themeSchema, preferredTheme());
  const [motion, setMotion] = useStoredState<MotionName>(KEYS.motion, motionSchema, DEFAULT_MOTION);
  const [initialUrl] = useState(() => parseUrlState(window.location.search));
  const [units, setUnits] = useStoredState(
    KEYS.units,
    unitsSchema,
    initialUrl.unit ?? DEFAULT_UNITS,
  );
  const [recents, setRecents] = useStoredState(KEYS.recents, recentsSchema, []);
  const [home, setHome] = useStoredState<Place | null>(KEYS.home, homeSchema, null);
  // WX-33: a link with a place id names one exact place, even when cities share a name.
  const linkPlaceId = initialUrl.city !== null ? initialUrl.id : null;
  const [selected, setSelected] = useState<Place | null>(() => {
    const urlCity = initialUrl.city?.toLowerCase();
    if (urlCity) {
      if (linkPlaceId !== null) {
        if (home && home.id === linkPlaceId) return home;
        const saved = recents.find((p) => p.id === linkPlaceId);
        if (saved) return saved;
        if (initialUrl.lat !== null && initialUrl.lon !== null) {
          return {
            id: linkPlaceId,
            name: initialUrl.city ?? "",
            latitude: initialUrl.lat,
            longitude: initialUrl.lon,
            country: null,
            admin1: null,
          };
        }
      }
      if (home && home.name.toLowerCase() === urlCity) return home;
      const fromRecents = recents.find((p) => p.name.toLowerCase() === urlCity);
      if (fromRecents) return fromRecents;
      return null;
    }
    return home ?? recents[0] ?? null;
  });
  const [pendingUrlCity, setPendingUrlCity] = useState<string | null>(() => {
    const urlCity = initialUrl.city;
    if (!urlCity) return null;
    if (linkPlaceId !== null) {
      if (home && home.id === linkPlaceId) return null;
      if (recents.some((p) => p.id === linkPlaceId)) return null;
      if (initialUrl.lat !== null && initialUrl.lon !== null) return null;
    }
    const lower = urlCity.toLowerCase();
    if (home && home.name.toLowerCase() === lower) return null;
    if (recents.some((p) => p.name.toLowerCase() === lower)) return null;
    return urlCity;
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<{
    city: string;
    kind: "missing" | "failed";
  } | null>(null);
  const [retryingLink, setRetryingLink] = useState(false);
  const retryController = useRef<AbortController | null>(null);
  const fallbackRef = useRef<Place | null>(null);

  useEffect(() => {
    fallbackRef.current = home ?? recents[0] ?? null;
  }, [home, recents]);

  useEffect(() => () => retryController.current?.abort(), []);

  function clearLinkError() {
    retryController.current?.abort();
    retryController.current = null;
    setRetryingLink(false);
    setLinkError(null);
  }

  function retryLink() {
    if (!linkError || retryController.current) return;
    const city = linkError.city;
    const controller = new AbortController();
    retryController.current = controller;
    setRetryingLink(true);
    void searchPlaces(city, controller.signal)
      .then((places) => {
        if (controller.signal.aborted) return;
        const first = places[0];
        if (first) {
          setSelected(first);
          setSelectedDate(null);
          setLinkError(null);
        } else {
          setLinkError({ city, kind: "missing" });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLinkError({ city, kind: "failed" });
      })
      .finally(() => {
        if (retryController.current === controller) {
          retryController.current = null;
          setRetryingLink(false);
        }
      });
  }
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const openerRef = useRef<HTMLElement | null>(null);
  const closeShortcutsRef = useRef<HTMLButtonElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const [backupNotice, setBackupNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(
    null,
  );
  const online = useOnlineStatus();
  const forecast = useForecast(selected);

  function choose(place: Place) {
    clearLinkError();
    setPendingUrlCity(null);
    setSelected(place);
    setSelectedDate(null);
    setRecents((list) => addRecent(list, place));
  }

  function handleExportPrefs() {
    downloadPrefsBackup({ home, recents, unit: units });
    setBackupNotice({ kind: "ok", text: "Preferences exported." });
  }

  async function handleImportPrefs(file: File | undefined) {
    if (!file) return;
    let raw: string;
    if (typeof file.text === "function") {
      raw = await file.text();
    } else {
      raw = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("Read failed"));
        reader.readAsText(file);
      });
    }
    const parsed = parsePrefsBackup(raw);
    if (!parsed.ok) {
      setBackupNotice({ kind: "error", text: `Import failed: ${parsed.error}` });
      return;
    }
    clearLinkError();
    setPendingUrlCity(null);
    setHome(parsed.data.home);
    setRecents(parsed.data.recents);
    setUnits(parsed.data.unit);
    if (parsed.data.home) {
      setSelected(parsed.data.home);
      setSelectedDate(null);
    }
    setBackupNotice({
      kind: "ok",
      text: parsed.migrated ? "Legacy preferences migrated and imported." : "Preferences imported.",
    });
  }

  function toggleHome(place: Place) {
    setHome((prev) => (prev?.id === place.id ? null : place));
  }

  useEffect(() => applyTheme(theme), [theme]);

  useEffect(() => {
    if (initialUrl.unit) {
      setUnits(initialUrl.unit);
    }
  }, [initialUrl.unit, setUnits]);

  useEffect(() => {
    if (!pendingUrlCity) return;
    const controller = new AbortController();
    void searchPlaces(pendingUrlCity, controller.signal)
      .then((places) => {
        if (controller.signal.aborted) return;
        const first = places[0];
        if (first) {
          setSelected(first);
          setSelectedDate(null);
        } else {
          setSelected(fallbackRef.current);
          setLinkError({ city: pendingUrlCity, kind: "missing" });
        }
        setPendingUrlCity(null);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSelected(fallbackRef.current);
          setLinkError({ city: pendingUrlCity, kind: "failed" });
          setPendingUrlCity(null);
        }
      });
    return () => controller.abort();
  }, [pendingUrlCity]);

  // WX-33: while a link is being looked up or could not be opened, keep its parameters unchanged.
  const keepLinkParams = pendingUrlCity !== null || linkError !== null;
  useEffect(() => {
    if (keepLinkParams) {
      syncUrlState({ city: pendingUrlCity ?? linkError?.city ?? null, unit: units });
      return;
    }
    const isLocation = selected?.id === LOCATION_PLACE_ID;
    syncUrlState({
      city: selected?.name ?? null,
      unit: units,
      place:
        selected && !isLocation
          ? { id: selected.id, latitude: selected.latitude, longitude: selected.longitude }
          : null,
    });
  }, [selected, pendingUrlCity, units, keepLinkParams, linkError]);

  function openShortcuts() {
    openerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setShortcutsOpen(true);
  }

  function closeShortcuts() {
    setShortcutsOpen(false);
    const opener = openerRef.current;
    openerRef.current = null;
    if (opener && opener.isConnected) {
      window.setTimeout(() => opener.focus(), 0);
    }
  }

  useEffect(() => {
    if (shortcutsOpen) {
      closeShortcutsRef.current?.focus();
    }
  }, [shortcutsOpen]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && shortcutsOpen) {
        event.preventDefault();
        closeShortcuts();
        return;
      }
      const action = resolveShortcut(event);
      if (!action) return;
      if (action === "focus-search") {
        event.preventDefault();
        searchInputRef.current?.focus();
      } else if (action === "toggle-units") {
        event.preventDefault();
        setUnits((prev) => (prev === "metric" ? "imperial" : "metric"));
      } else if (action === "toggle-help") {
        event.preventDefault();
        if (shortcutsOpen) closeShortcuts();
        else openShortcuts();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [setUnits, shortcutsOpen]);

  return (
    <div className="app">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="app-header">
        <h1 className="app-title">Weather</h1>
        <div className="controls">
          <div className="theme-controls">
            <ThemeSwitcher value={theme} onChange={setTheme} />
            <MotionToggle value={motion} onChange={setMotion} />
          </div>
          <UnitToggle value={units} onChange={setUnits} />
          <button
            type="button"
            className="button"
            aria-label="Keyboard shortcuts"
            aria-haspopup="dialog"
            aria-expanded={shortcutsOpen}
            onClick={openShortcuts}
          >
            ?
          </button>
        </div>
      </header>

      {!online ? (
        <p role="status" className="banner">
          You are offline. Saved forecasts may be out of date.
        </p>
      ) : null}

      <main id="main" tabIndex={-1} className="app-main">
        <SearchBox
          onSelect={choose}
          inputRef={searchInputRef}
          {...(debounceMs !== undefined ? { debounceMs } : {})}
        />
        {/* Not added to recent cities: the location is never stored. */}
        <LocateButton
          onLocate={(place) => {
            clearLinkError();
            setPendingUrlCity(null);
            setSelected(place);
          }}
        />
        <div className="recent-row">
          <RecentCities
            places={recents}
            selectedId={selected?.id ?? null}
            homeId={home?.id ?? null}
            onSelect={choose}
            onClear={() => setRecents([])}
            onRemove={(p) => setRecents((list) => removeRecent(list, p.id))}
          />
          <div className="prefs-backup" aria-label="Preferences backup">
            <button type="button" className="button" onClick={handleExportPrefs}>
              Export prefs
            </button>
            <button
              type="button"
              className="button"
              onClick={() => importInputRef.current?.click()}
            >
              Import prefs
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              aria-label="Import preferences file"
              style={{ display: "none" }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                void handleImportPrefs(file);
              }}
            />
            {backupNotice ? (
              <p role={backupNotice.kind === "error" ? "alert" : "status"} className="small">
                {backupNotice.text}
              </p>
            ) : null}
          </div>
        </div>

        {linkError ? (
          <div role="alert" className="card error">
            <p>
              {linkError.kind === "missing"
                ? 'Could not find the city "' +
                  linkError.city +
                  '" from this link. Search for another city.'
                : 'Could not look up the city "' + linkError.city + '" from this link.'}
            </p>
            <div className="error-actions">
              {linkError.kind === "failed" ? (
                <button
                  type="button"
                  className="button"
                  onClick={retryLink}
                  disabled={retryingLink}
                >
                  Try again
                </button>
              ) : null}
              <button type="button" className="button" onClick={clearLinkError}>
                Dismiss
              </button>
            </div>
          </div>
        ) : null}

        <div aria-live="polite" className="results">
          {selected === null ? (
            <p className="empty">Search for a city to see its weather.</p>
          ) : forecast.isPending ? (
            <p role="status" className="empty">
              Loading the forecast for {selected.name}…
            </p>
          ) : forecast.isError && forecast.data === undefined ? (
            <div role="alert" className="card error">
              <p>The forecast for {selected.name} could not be loaded.</p>
              <div className="error-actions">
                <button type="button" className="button" onClick={() => void forecast.refetch()}>
                  Try again
                </button>
                {home?.id === selected.id ? (
                  <button type="button" className="button" onClick={() => setHome(null)}>
                    Clear home
                  </button>
                ) : null}
              </div>
            </div>
          ) : (
            (() => {
              const activeDate =
                selectedDate && forecast.data.days.some((d) => d.date === selectedDate)
                  ? selectedDate
                  : (forecast.data.days[0]?.date ?? "");
              return (
                <>
                  <CurrentConditions
                    place={selected}
                    forecast={forecast.data}
                    units={units}
                    selectedDate={activeDate}
                    isHome={home?.id === selected.id}
                    onToggleHome={toggleHome}
                    onRefresh={() => void forecast.refetch()}
                    isRefreshing={forecast.isFetching}
                    refreshFailed={forecast.isRefetchError}
                  />
                  {forecast.data.days
                    .filter((day) => day.date === activeDate)
                    .map((day) => (
                      <DayNotices key={day.date} day={day} units={units} />
                    ))}
                  <HourlyStrip
                    forecast={forecast.data}
                    selectedDate={activeDate}
                    onSelectDate={setSelectedDate}
                    units={units}
                    cityName={selected.name}
                  />
                  <WeekSummary
                    days={forecast.data.days.slice(1, 1 + FORECAST_LENGTH)}
                    units={units}
                  />
                  <ForecastList
                    forecast={forecast.data}
                    units={units}
                    selectedDate={activeDate}
                    onSelectDate={setSelectedDate}
                  />
                </>
              );
            })()
          )}
        </div>
      </main>

      <footer className="app-footer">
        Weather data by{" "}
        <a href="https://open-meteo.com/" rel="noreferrer">
          Open-Meteo.com
        </a>{" "}
        (CC BY 4.0). No account, no API key. Nothing is sent except the city you search for, or your
        location rounded to about 1 km if you ask for it.
      </footer>
      {shortcutsOpen ? (
        <div
          className="shortcuts-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shortcuts-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeShortcuts();
          }}
        >
          <div className="shortcuts-dialog">
            <h2 id="shortcuts-title">Keyboard shortcuts</h2>
            <dl>
              {SHORTCUTS.map((item) => (
                <div key={item.key}>
                  <dt>
                    <kbd>{item.key}</kbd>
                  </dt>
                  <dd>{item.description}</dd>
                </div>
              ))}
            </dl>
            <button
              ref={closeShortcutsRef}
              type="button"
              className="button"
              onClick={closeShortcuts}
            >
              Close
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
