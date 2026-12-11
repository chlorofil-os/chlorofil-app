#!/usr/bin/env node
/**
 * create-chlorofil: scaffolds a new ChloroFilOS application from the `chlorofil-app` starter that
 * ships inside this package (`template/`, built at pack time by scripts/build-template.mjs).
 *
 *   npm create @chlorofil-os/chlorofil [dir] -- [--name <pkg-name>] [--force]
 *
 * Copies the template into `dir` (asked for when missing and stdin is a TTY), restores the
 * dotfiles (`_x` → `.x`), names the package after `dir` (or `--name`) at version 0.1.0, titles
 * the page and the PWA manifest, and runs `git init` when git is available and `dir` is not
 * already inside a work tree. Zero dependencies.
 */
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";

const TEMPLATE = join(import.meta.dirname, "template");
const DEFAULT_DIR = "chlorofil-app";
const NAME_RE = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;

const USAGE = `Usage: create-chlorofil [dir] [--name <pkg-name>] [--force]

  dir          target directory (asked for when missing on a terminal)
  --name       package.json name (default: derived from the directory name)
  --force      write into a non-empty directory, overwriting files of the same name
  -h, --help   this text`;

/** Prints `message` and exits with status 1. */
function fail(message) {
  console.error(`create-chlorofil: ${message}`);
  process.exit(1);
}

/** An npm-valid package name derived from a directory name. */
function toPackageName(dir) {
  const name = dir
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-._~]+/g, "-")
    .replace(/^[-._~]+|[-]+$/g, "");
  return name || DEFAULT_DIR;
}

/** A display title from a package name: `@scope/my-app` → `My App`. */
function toTitle(name) {
  return name
    .replace(/^@[^/]+\//, "")
    .split(/[-._~]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
}

/** Asks for the target directory on a terminal. */
async function askDir() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (await rl.question(`Project directory (${DEFAULT_DIR}): `)).trim();
    return answer || DEFAULT_DIR;
  } finally {
    rl.close();
  }
}

/** Copies the template into `dir`, each `_x` path segment restored to `.x`. */
function copyTemplate(dir) {
  for (const entry of readdirSync(TEMPLATE, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const from = join(entry.parentPath, entry.name);
    const to = join(
      dir,
      ...relative(TEMPLATE, from)
        .split(sep)
        .map((segment) => (segment.startsWith("_") ? `.${segment.slice(1)}` : segment)),
    );
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(from, to);
  }
}

/** Rewrites a JSON file through `edit`, keeping two-space indentation and a final newline. */
function editJson(path, edit) {
  const json = JSON.parse(readFileSync(path, "utf8"));
  edit(json);
  writeFileSync(path, `${JSON.stringify(json, null, 2)}\n`);
}

/** Sets the package name, version and description, and the titles of the page and manifest. */
function personalise(dir, name, title) {
  editJson(join(dir, "package.json"), (pkg) => {
    pkg.name = name;
    pkg.version = "0.1.0";
    pkg.description = "";
    delete pkg.repository;
    delete pkg.homepage;
    delete pkg.bugs;
  });
  const lock = join(dir, "package-lock.json");
  if (existsSync(lock)) {
    editJson(lock, (json) => {
      json.name = name;
      json.version = "0.1.0";
      if (json.packages?.[""]) {
        json.packages[""].name = name;
        json.packages[""].version = "0.1.0";
      }
    });
  }
  const html = join(dir, "index.html");
  const escaped = title.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  writeFileSync(
    html,
    readFileSync(html, "utf8").replace(/<title>[^<]*<\/title>/, `<title>${escaped}</title>`),
  );
  editJson(join(dir, "public", "manifest.webmanifest"), (manifest) => {
    manifest.name = title;
    manifest.short_name = title;
  });
}

/** `git init` in `dir` when git exists and `dir` is not inside a work tree; quiet otherwise. */
function gitInit(dir) {
  const inside = spawnSync("git", ["rev-parse", "--is-inside-work-tree"], {
    cwd: dir,
    stdio: "ignore",
  });
  if (inside.error || inside.status === 0) return false;
  return spawnSync("git", ["init", "-q"], { cwd: dir, stdio: "ignore" }).status === 0;
}

/** Parses the arguments, scaffolds the app and prints the next steps. */
async function main() {
  let parsed;
  try {
    parsed = parseArgs({
      allowPositionals: true,
      options: {
        name: { type: "string" },
        force: { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    });
  } catch (error) {
    fail(`${error.message}\n\n${USAGE}`);
  }
  const { values, positionals } = parsed;
  if (values.help) {
    console.log(USAGE);
    return;
  }
  if (positionals.length > 1) fail(`one directory expected, got ${positionals.length}\n\n${USAGE}`);
  if (!existsSync(TEMPLATE)) fail(`template/ missing from the package (${TEMPLATE})`);

  let dirArg = positionals[0];
  if (!dirArg) {
    if (!process.stdin.isTTY) fail(`no directory given\n\n${USAGE}`);
    dirArg = await askDir();
  }
  const dir = resolve(dirArg);
  const name = values.name ?? toPackageName(basename(dir));
  if (name.length > 214 || !NAME_RE.test(name)) fail(`"${name}" is not a valid npm package name`);

  if (existsSync(dir)) {
    if (!statSync(dir).isDirectory()) fail(`${dir} exists and is not a directory`);
    if (readdirSync(dir).length && !values.force) {
      fail(`${dir} is not empty (pass --force to write into it)`);
    }
  }
  mkdirSync(dir, { recursive: true });
  copyTemplate(dir);
  const title = toTitle(name) || "ChloroFilOS App";
  personalise(dir, name, title);
  const git = gitInit(dir);

  const cd = relative(process.cwd(), dir) || ".";
  console.log(`
Created ${name} in ${dir}${git ? " (git init)" : ""}.

Next steps:
${cd === "." ? "" : `  cd ${cd.includes(" ") ? JSON.stringify(cd) : cd}\n`}  npm install
  npm run dev`);
}

await main();
