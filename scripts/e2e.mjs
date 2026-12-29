// Browser tests (WX-32) for searching and viewing a forecast in real Chrome.
// Open-Meteo geocoding and forecast requests are answered with fixed fixtures from
// scripts/fixtures/weather, so the tests never depend on the live service.
//
// Runs in CI as the `e2e` job in .github/workflows/deploy.yml (the runner's Chrome), and locally with:
//   npm run build && npm run e2e
// It starts `vite preview` on the existing build itself and stops it at the end, also on failure.
// Needs a Chrome binary (CHROME, default /usr/bin/google-chrome). APP_URL skips starting the server.
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");

const PORT = 4179;
const BASE = process.env.APP_URL ?? `http://127.0.0.1:${PORT}/WeatherReact/`;
const SHOTS = process.env.E2E_SHOTS ?? "e2e-screenshots";
const fixture = (name) =>
  readFileSync(new URL(`./fixtures/weather/${name}.json`, import.meta.url), "utf8");

let server;
function stopServer() {
  if (server && server.exitCode === null) {
    try {
      process.kill(-server.pid, "SIGTERM");
    } catch {
      server.kill("SIGTERM");
    }
  }
}
process.on("exit", stopServer);
process.on("SIGINT", () => process.exit(130));
process.on("SIGTERM", () => process.exit(143));

async function ensureServer() {
  if (process.env.APP_URL) return;
  server = spawn(
    "npx",
    ["vite", "preview", "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"],
    { detached: true, stdio: "ignore" },
  );
  let up = false;
  for (let i = 0; i < 60 && !up; i += 1) {
    try {
      up = (await fetch(BASE)).ok;
    } catch {
      up = false;
    }
    if (!up) await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (!up) {
    console.error(`vite preview did not start on ${BASE}. Run npm run build first.`);
    process.exit(1);
  }
}

const failures = [];
let passed = 0;

/** Opens a page with mocked APIs. `forecastFails` makes the next forecast requests fail until cleared. */
async function openPage(
  browser,
  { theme = "khaki", width = 1280, path = "", forecastFails = { on: false } } = {},
) {
  const ctx = await browser.newContext({
    viewport: { width, height: 900 },
    reducedMotion: "reduce",
    serviceWorkers: "block",
    timezoneId: "Europe/Berlin",
  });
  await ctx.addInitScript(
    (t) => localStorage.setItem("weather.v1.theme", JSON.stringify(t)),
    theme,
  );
  const cors = { "access-control-allow-origin": "*", "content-type": "application/json" };
  await ctx.route(/geocoding-api\.open-meteo\.com/, async (route) => {
    const name = (new URL(route.request().url()).searchParams.get("name") ?? "").toLowerCase();
    const body = name.startsWith("ham")
      ? fixture("geocode-hamburg")
      : name.startsWith("ber")
        ? fixture("geocode-berlin")
        : "{}";
    await route.fulfill({ status: 200, headers: cors, body });
  });
  await ctx.route(/^https:\/\/api\.open-meteo\.com\//, async (route) => {
    if (forecastFails.on) {
      await route.fulfill({ status: 503, headers: cors, body: "{}" });
      return;
    }
    const lat = Number(new URL(route.request().url()).searchParams.get("latitude"));
    const body = lat > 53 ? fixture("forecast-hamburg") : fixture("forecast-berlin");
    await route.fulfill({ status: 200, headers: cors, body });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(BASE + path, { waitUntil: "load" });
  return { ctx, page, errors };
}

async function search(page, query, option) {
  await page.getByRole("combobox", { name: "Search for a city" }).fill(query);
  const opt = page.getByRole("option", { name: new RegExp(option) }).first();
  await opt.waitFor();
  await opt.click();
}

async function test(browser, name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`ok   ${name}`);
  } catch (err) {
    failures.push(name);
    console.error(`FAIL ${name}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

await ensureServer();
mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
});

await test(browser, "search for a city and open it", async () => {
  const { ctx, page } = await openPage(browser);
  await search(page, "Berlin", "Berlin");
  await page.getByRole("region", { name: /Next 5 days/ }).waitFor();
  assert(
    await page
      .getByRole("heading", { name: /Berlin/ })
      .first()
      .isVisible(),
    "Berlin heading missing",
  );
  const days = await page
    .getByRole("region", { name: /Next 5 days/ })
    .getByRole("listitem")
    .count();
  assert(days === 5, `expected 5 forecast days, got ${days}`);
  assert(new URL(page.url()).searchParams.get("city") === "Berlin", "city not in URL");
  await ctx.close();
});

await test(browser, "switch between metric and imperial units", async () => {
  const { ctx, page } = await openPage(browser);
  await search(page, "Berlin", "Berlin");
  await page.getByRole("region", { name: /Next 5 days/ }).waitFor();
  const current = page.locator("section.current");
  assert((await current.innerText()).includes("°"), "temperature missing");
  await page.getByRole("button", { name: "Fahrenheit", exact: true }).click();
  assert(
    (await page
      .getByRole("button", { name: "Fahrenheit", exact: true })
      .getAttribute("aria-pressed")) === "true",
    "Fahrenheit not pressed",
  );
  // 4 °C is 39 °F.
  await current.getByText("39°").first().waitFor();
  assert(new URL(page.url()).searchParams.get("unit") === "imperial", "unit not in URL");
  await page.getByRole("button", { name: "Celsius", exact: true }).click();
  await current.getByText("4°").first().waitFor();
  assert(
    (await page
      .getByRole("button", { name: "Celsius", exact: true })
      .getAttribute("aria-pressed")) === "true",
    "Celsius not pressed",
  );
  await ctx.close();
});

await test(browser, "select another forecast day", async () => {
  const { ctx, page } = await openPage(browser);
  await search(page, "Berlin", "Berlin");
  const list = page.getByRole("region", { name: /Next 5 days/ });
  await list.waitFor();
  const buttons = list.locator("button.day-button");
  assert((await buttons.count()) === 5, "forecast days are not selectable");
  const before = await page.locator("#hourly-title").innerText();
  await buttons.nth(2).click();
  assert((await buttons.nth(2).getAttribute("aria-pressed")) === "true", "chosen day not pressed");
  const after = await page.locator("#hourly-title").innerText();
  assert(before !== after, `hourly heading did not change (${before})`);
  await ctx.close();
});

await test(browser, "set a home city and reload", async () => {
  const { ctx, page } = await openPage(browser);
  await search(page, "Hamburg", "Hamburg");
  await page.getByRole("region", { name: /Next 5 days/ }).waitFor();
  await page.getByRole("button", { name: "Set as home" }).click();
  assert(
    (await page.getByRole("button", { name: "Clear home" }).getAttribute("aria-pressed")) ===
      "true",
    "home not set",
  );
  await page.goto(BASE, { waitUntil: "load" });
  await page.getByRole("region", { name: /Next 5 days/ }).waitFor();
  assert(
    await page
      .getByRole("heading", { name: /Hamburg/ })
      .first()
      .isVisible(),
    "home city not shown after reload",
  );
  assert(
    (await page.getByRole("button", { name: "Clear home" }).count()) === 1,
    "home flag lost after reload",
  );
  await ctx.close();
});

await test(browser, "open a shared city link", async () => {
  const { ctx, page } = await openPage(browser, { path: "?city=Hamburg&unit=imperial" });
  await page.getByRole("region", { name: /Next 5 days/ }).waitFor();
  assert(
    await page
      .getByRole("heading", { name: /Hamburg/ })
      .first()
      .isVisible(),
    "shared city not opened",
  );
  assert(
    (await page
      .getByRole("button", { name: "Fahrenheit", exact: true })
      .getAttribute("aria-pressed")) === "true",
    "shared unit not applied",
  );
  await ctx.close();
});

await test(browser, "show the error and retry when the forecast request fails", async () => {
  const forecastFails = { on: true };
  const { ctx, page } = await openPage(browser, { forecastFails });
  await search(page, "Berlin", "Berlin");
  const alert = page.getByRole("alert").filter({ hasText: "could not be loaded" });
  await alert.waitFor({ timeout: 20000 });
  forecastFails.on = false;
  await alert.getByRole("button", { name: "Try again" }).click();
  await page.getByRole("region", { name: /Next 5 days/ }).waitFor();
  assert((await alert.count()) === 0, "error still shown after retry");
  await ctx.close();
});

for (const theme of ["khaki", "graphite"]) {
  await test(browser, `main flow in the ${theme} theme at 1280 px`, async () => {
    const { ctx, page, errors } = await openPage(browser, { theme, width: 1280 });
    try {
      await search(page, "Berlin", "Berlin");
      await page.getByRole("region", { name: /Next 5 days/ }).waitFor();
      await page.getByRole("button", { name: "Fahrenheit", exact: true }).click();
      const stored = await page.evaluate(() => document.documentElement.dataset.theme ?? "");
      assert(stored === theme, `theme is ${stored}, expected ${theme}`);
      const overflow = await page.evaluate(() => {
        window.scrollTo(10000, 0);
        const x = window.scrollX;
        window.scrollTo(0, 0);
        return x;
      });
      assert(overflow <= 0, `horizontal overflow ${overflow}px`);
      assert(errors.length === 0, `page errors: ${errors.join("; ")}`);
    } catch (err) {
      await page.screenshot({ path: `${SHOTS}/${theme}-1280.png`, fullPage: true });
      throw err;
    }
    await ctx.close();
  });
}

await test(browser, "no horizontal overflow at 390 px", async () => {
  const { ctx, page } = await openPage(browser, { width: 390 });
  try {
    await search(page, "Berlin", "Berlin");
    await page.getByRole("region", { name: /Next 5 days/ }).waitFor();
    const overflow = await page.evaluate(() => {
      window.scrollTo(10000, 0);
      const x = window.scrollX;
      window.scrollTo(0, 0);
      return x;
    });
    assert(overflow <= 0, `horizontal overflow ${overflow}px`);
  } catch (err) {
    await page.screenshot({ path: `${SHOTS}/390.png`, fullPage: true });
    throw err;
  }
  await ctx.close();
});

await browser.close();
stopServer();
console.log(`${passed} passed, ${failures.length} failed`);
process.exit(failures.length > 0 ? 1 : 0);
