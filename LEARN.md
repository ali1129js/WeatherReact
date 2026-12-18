# LEARN: Weather

What this project teaches, and why the code is shaped the way it is. File pointers are given so you
can read the real thing next to the explanation.

Live: https://ali1129js.github.io/WeatherReact/

## 1. Abortable search

**Files:** `src/hooks/useCitySearch.ts`, `src/hooks/useDebouncedValue.ts`, `src/api/openMeteo.ts`

Typing "Berlin" fires several searches: "Be", "Ber", "Berl"... If the answer for "Ber" arrives after
the answer for "Berlin", the list would show the wrong cities. Two layers prevent that.

1. **Debounce first.** `useDebouncedValue(typed, 300)` only passes the text on after 300 ms without a
   keystroke, so a fast typist sends one request instead of six.
2. **Abort the old request.** TanStack Query gives every `queryFn` an `AbortSignal`
   (`queryFn: ({ signal }) => searchPlaces(term, signal)`). When the query key changes, the previous
   query loses its observer and the library aborts its signal. `getJson` passes that signal to
   `fetch(url, { signal })`, so the browser cancels the request and the stale answer is dropped.

The query key is `["places", term.toLowerCase()]`, so "Berlin" and "berlin" share one cache entry.
Results are shown only when `typed === term`, so a list never belongs to text the user has already
changed. Searches need at least two characters (`MIN_QUERY_LENGTH`).

Why it matters: without the abort, race conditions depend on network timing and are hard to
reproduce. Letting the cache library cancel requests removes the race instead of papering over it.

## 2. Zod on the API boundary

**Files:** `src/api/schemas.ts`, `src/api/openMeteo.ts`, `src/test/schemas.test.ts`

TypeScript types disappear at runtime. A response typed as `Forecast` is only a promise from the
compiler; the server can still send something else (a missing field, a string where a number was,
an error body). So every response is checked with Zod before the app uses it:

```ts
const parsed = schema.safeParse(await res.json());
if (!parsed.success) throw new ApiError("shape", "The weather service sent an unexpected response");
return parsed.data;
```

Things to notice in `schemas.ts`:

- **Two error kinds.** `ApiError` has `kind: "http"` (the status was not ok) or `kind: "shape"`
  (the JSON did not match). The UI can tell "service down" from "service changed".
- **The API omits fields.** The geocoding API leaves out `results` entirely when nothing matches,
  so the raw schema marks it `.optional()` and the transform turns it into `[]`. Optional
  `country` and `admin1` become `null`, so the rest of the app handles one "missing" value.
- **Ranges are checked.** Latitude must be between -90 and 90, longitude between -180 and 180.
- **Rename and reshape once.** The schema maps snake_case API fields (`temperature_2m`) to small
  domain types (`temperatureC`). Components never see the raw API shape.

The same idea protects `localStorage`: saved recent cities and units are validated with Zod when
read back, and corrupt data is ignored (`src/lib/storage.ts`).

Rule of thumb: validate data where it enters your program, then trust the types inside.

## 3. The offline service worker

**Files:** `public/sw.js`, `src/registerServiceWorker.ts`, `src/test/serviceWorker.test.ts`

A service worker is a script the browser runs apart from the page. It can intercept network
requests and answer them from a cache.

- **Registration only in production** (`registerServiceWorker`): dev and tests never see a stale
  worker. The scope is the app's base path, so the worker only handles this app on GitHub Pages.
- **Two caches.** `weather-shell-<VERSION>` holds the page and built assets;
  `weather-data-<VERSION>` holds Open-Meteo answers. Bumping `VERSION` drops every old cache on
  `activate`, which also deletes caches from earlier versions.
- **Network first.** `networkFirst` tries `fetch` and stores a copy of every ok response. Only if
  the network fails does it fall back to the cached copy. For page navigations it falls back to
  the cached start page (`BASE`). So a new deploy is picked up as soon as you are online, and the
  app still opens offline after the first visit.
- **Bounded data cache.** `trim` keeps at most 60 API answers (`MAX_DATA_ENTRIES`).
- **Only GET requests** from this origin under the base path, plus the two Open-Meteo hosts, are
  handled. Everything else goes straight to the network.
- It is plain JavaScript on purpose: it is served as-is from `public/`, outside the Vite bundle.

## Practice

1. In DevTools, throttle the network and type a city quickly. Watch the earlier search requests get
   cancelled.
2. Change `forecastResponseSchema` to require a field the API does not send, and see the
   `shape` error path in the UI.
3. Load the live site once, switch DevTools to Offline, and reload.
