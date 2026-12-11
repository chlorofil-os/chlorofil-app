#!/usr/bin/env node
/**
 * Runs the browser suites (`npm run test:e2e [-- suite ...]`): starts its own Vite dev server on
 * a free 127.0.0.1 port, warms it up (so dependency optimisation has finished), and runs each suite as a plain `node` script with BASE_URL set, one at a time.
 * Logs go to e2e/out/runs/<timestamp>/. Exit code 1 when any suite fails.
 */
import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync, writeFileSync } from "node:fs";
import { createServer as createNetServer } from "node:net";
import { join } from "node:path";
import { createServer } from "vite";
import { chromium } from "@playwright/test";

const HERE = import.meta.dirname;
const APP = join(HERE, "..");
const OUT = join(HERE, "out");

/** Every suite, in run order. A suite is `<name>.mjs` in this directory. */
const SUITES = ["smoke"];

const SUITE_TIMEOUT_MS = 5 * 60 * 1000;

/** A port nothing listens on right now. */
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createNetServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/** Loads the app twice, so Vite's dependency optimisation has finished before a suite starts. */
async function warmUp(baseUrl) {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    for (let i = 0; i < 2; i++) {
      await page.goto(baseUrl, { waitUntil: "networkidle" });
      await page.locator("main[data-chlorofil-card]").waitFor({ state: "visible", timeout: 60000 });
    }
  } finally {
    await browser.close();
  }
}

/** Runs one suite; resolves to its exit code, its reporter summary line and its FAIL lines. */
function runSuite(name, env, logFile) {
  return new Promise((resolve) => {
    const log = createWriteStream(logFile);
    const child = spawn(process.execPath, [join(HERE, `${name}.mjs`)], { cwd: HERE, env });
    let text = "";
    const take = (chunk) => {
      text += chunk;
      log.write(chunk);
    };
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    const timer = setTimeout(() => child.kill("SIGKILL"), SUITE_TIMEOUT_MS);
    child.on("close", (code) => {
      clearTimeout(timer);
      log.end();
      const lines = text.split("\n");
      const summary = lines.filter((l) => l.startsWith(`${name}: `)).pop() ?? "(no summary line)";
      const fails = lines.filter((l) => l.startsWith("FAIL"));
      resolve({ code: code ?? 1, summary, fails });
    });
  });
}

const requested = process.argv.slice(2).map((s) => s.replace(/\.mjs$/, ""));
const unknown = requested.filter((s) => !SUITES.includes(s));
if (unknown.length) {
  console.error(`unknown suite(s): ${unknown.join(", ")}; known: ${SUITES.join(", ")}`);
  process.exit(2);
}
const suites = requested.length ? requested : SUITES;
const runDir = join(OUT, "runs", new Date().toISOString().replace(/[:.]/g, "-"));
mkdirSync(runDir, { recursive: true });

const port = await freePort();
const server = await createServer({
  root: APP,
  logLevel: "warn",
  clearScreen: false,
  optimizeDeps: { entries: ["index.html"] },
  server: { host: "127.0.0.1", port, strictPort: true, watch: { ignored: ["**/e2e/**"] } },
});
await server.listen();
const baseUrl = `http://127.0.0.1:${port}/`;
process.on("SIGINT", () => server.close().finally(() => process.exit(130)));

let failed = 0;
try {
  await warmUp(baseUrl);
  console.log(`e2e: dev server ${baseUrl}; logs ${runDir}`);
  const env = { ...process.env, BASE_URL: baseUrl };
  delete env.NODE_ENV;
  const summary = [];
  for (const name of suites) {
    const started = Date.now();
    const r = await runSuite(name, env, join(runDir, `${name}.log`));
    const line = `${name} exit=${r.code} ${Math.round((Date.now() - started) / 1000)}s :: ${r.summary}`;
    console.log(line);
    for (const f of r.fails) console.log(`  ${f.slice(0, 300)}`);
    summary.push(line);
    if (r.code !== 0) failed++;
  }
  writeFileSync(join(runDir, "summary.txt"), `${summary.join("\n")}\n`);
  console.log(`e2e: ${suites.length - failed}/${suites.length} suites passed`);
} finally {
  await server.close();
}
process.exit(failed ? 1 : 0);
