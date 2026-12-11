#!/usr/bin/env node
/**
 * Scaffold test (`npm run test:scaffold -- <out-dir> [--install]`, CI): packs this package into
 * `<out-dir>`, runs the CLI from the tarball into `<out-dir>/my-app`, and checks the result: key
 * files present, dotfiles restored, package name, version and titles set, the create package's
 * own files and strip-marked lines absent, a second run into the non-empty directory refused.
 * `--install` then runs `npm install` and `npm run check` in the new app. Exit code 1 on the
 * first failure.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

const CREATE = join(import.meta.dirname, "..");

/** Files every scaffolded app has. */
const PRESENT = [
  "package.json",
  "package-lock.json",
  "index.html",
  "src/main.tsx",
  "public/manifest.webmanifest",
  "LICENSE",
  "README.md",
  "Dockerfile",
  ".gitignore",
  ".dockerignore",
  ".prettierrc.json",
  ".markdownlint-cli2.jsonc",
  ".github/workflows/ci.yml",
];

/** Paths no scaffolded app has. */
const ABSENT = ["create", "tmp", "node_modules", "dist", "e2e/out", "_gitignore"];

/** Throws with `message` unless `condition`. */
function assert(condition, message) {
  if (!condition) throw new Error(message);
}

/** Runs a command with inherited output; throws on a non-zero exit. */
function run(command, args, cwd) {
  console.log(`$ ${command} ${args.join(" ")}  (${cwd})`);
  const result = spawnSync(command, args, { cwd, stdio: "inherit" });
  assert(result.status === 0, `${command} ${args.join(" ")} exited ${result.status}`);
}

/** Every file under `dir`, relative, `/`-separated. */
function walk(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(dir.length + 1));
}

/** Checks the scaffolded app in `app` against the template it came from. */
function verify(app) {
  for (const path of PRESENT) assert(existsSync(join(app, path)), `missing ${path}`);
  for (const path of ABSENT) assert(!existsSync(join(app, path)), `leaked ${path}`);
  const files = walk(app).filter((path) => !path.startsWith(".git/"));
  const underscored = files.filter((path) => path.split("/").some((s) => s.startsWith("_")));
  assert(!underscored.length, `dotfiles not restored: ${underscored}`);
  for (const path of files) {
    const text = readFileSync(join(app, path), "latin1");
    assert(!text.includes("create-chlorofil:strip"), `strip marker left in ${path}`);
  }
  const pkg = JSON.parse(readFileSync(join(app, "package.json"), "utf8"));
  assert(pkg.name === "my-app", `package.json name ${pkg.name}`);
  assert(pkg.version === "0.1.0", `package.json version ${pkg.version}`);
  assert(pkg.description === "", "package.json description not reset");
  const lock = JSON.parse(readFileSync(join(app, "package-lock.json"), "utf8"));
  assert(lock.name === "my-app" && lock.packages[""].name === "my-app", "lockfile name");
  const html = readFileSync(join(app, "index.html"), "utf8");
  assert(html.includes("<title>My App</title>"), "index.html title");
  const manifest = JSON.parse(readFileSync(join(app, "public/manifest.webmanifest"), "utf8"));
  assert(manifest.name === "My App", `manifest name ${manifest.name}`);
  const ci = readFileSync(join(app, ".github/workflows/ci.yml"), "utf8");
  assert(
    !/create-chlorofil|create\//.test(ci) && !/^\s+publish:/m.test(ci),
    "ci.yml keeps the create package's jobs",
  );
  return files.length;
}

/** Packs, scaffolds, verifies and optionally installs and checks the new app. */
function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { install: { type: "boolean", default: false } },
  });
  assert(positionals.length === 1, "usage: smoke.mjs <out-dir> [--install]");
  const out = resolve(positionals[0]);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });

  const packed = JSON.parse(
    execFileSync("npm", ["pack", "--json", "--pack-destination", out], {
      cwd: CREATE,
      encoding: "utf8",
    }),
  );
  const tarball = join(out, packed[0].filename);
  console.log(`packed ${tarball}: ${packed[0].entryCount} files`);

  const app = join(out, "my-app");
  const exec = ["exec", "--yes", `--package=${tarball}`, "--", "create-chlorofil"];
  run("npm", [...exec, app], out);
  console.log(`scaffold ok: ${verify(app)} files`);

  const again = spawnSync("npm", [...exec, app], { cwd: out, encoding: "utf8" });
  assert(again.status !== 0 && /not empty/.test(again.stderr), "non-empty directory accepted");
  console.log("non-empty directory refused without --force");

  if (values.install) {
    run("npm", ["install", "--no-audit", "--no-fund"], app);
    run("npm", ["run", "check"], app);
  }
}

try {
  main();
} catch (error) {
  console.error(`scaffold test failed: ${error.message}`);
  process.exit(1);
}
