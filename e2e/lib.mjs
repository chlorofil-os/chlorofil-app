/**
 * Shared helpers for the browser suites. Plain Node ESM on the `playwright` library bundled with
 * @playwright/test. BASE_URL is set by run.mjs (its own dev server).
 */
import { chromium } from "@playwright/test";

if (!process.env.BASE_URL)
  throw new Error("BASE_URL is not set: run the suites through `npm run test:e2e`");
export const BASE_URL = process.env.BASE_URL;

/**
 * PASS / FAIL lines per check and the summary line run.mjs reads (`<suite>: n/m passed`); a
 * check is a function returning true, false or `{ ok, detail }`, and a throw counts as FAIL.
 */
export function createReporter(suite) {
  const results = [];
  const record = (id, ok, detail = "") => {
    results.push({ id, ok, detail });
    console.log(`${ok ? "PASS" : "FAIL"}  ${id}${detail ? `  — ${detail}` : ""}`);
    return ok;
  };
  const check = async (id, fn) => {
    try {
      const r = await fn();
      if (r === true || r === undefined) return record(id, true);
      if (r === false) return record(id, false);
      return record(id, !!r.ok, r.detail ?? "");
    } catch (e) {
      return record(id, false, `threw: ${String(e?.message ?? e).split("\n")[0]}`);
    }
  };
  const info = (msg) => console.log(`INFO  ${msg}`);
  const finish = () => {
    const failed = results.filter((r) => !r.ok);
    console.log(
      `\n${suite}: ${results.length - failed.length}/${results.length} passed` +
        (failed.length ? `; failed: ${failed.map((f) => f.id).join(", ")}` : ""),
    );
    process.exitCode = failed.length ? 1 : 0;
  };
  return { check, record, info, finish };
}

/** Chromium, headed when E2E_HEADED=1 (a local display), else headless (CI). */
export const launch = (options = {}) =>
  chromium.launch({ headless: process.env.E2E_HEADED !== "1", ...options });

/** Collects console errors and page errors of `page` into `log`. */
export function captureConsole(page, log) {
  page.on("console", (m) => {
    if (m.type() === "error") log.push(`console.error: ${m.text()}`);
  });
  page.on("pageerror", (e) => log.push(`pageerror: ${String(e?.stack ?? e)}`));
}

/** The card on the stage is rendered: its `<main>` is visible. */
export const settleStage = (page) =>
  page.locator("main[data-chlorofil-card]").waitFor({ state: "visible", timeout: 15000 });
