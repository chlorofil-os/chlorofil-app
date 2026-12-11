#!/usr/bin/env node
/**
 * Builds `create/template/` (the package's `prepack`): the repository's tracked files
 * (`git ls-files`, so ignored files, node_modules, tmp/, dist/ and e2e/out never ship) minus the
 * repo-only ones in `EXCLUDE`. Lines between `create-chlorofil:strip-begin` and
 * `create-chlorofil:strip-end` markers are dropped (the create package's CI step and publish
 * job, its docs). Every path segment that starts with `.` is renamed to start with `_`, because
 * npm drops or rewrites some dotfiles (`.gitignore`); the CLI restores them.
 */
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

const CREATE = join(import.meta.dirname, "..");
const REPO = join(CREATE, "..");
const TEMPLATE = join(CREATE, "template");

/** Tracked paths a new app does not get: the create package itself. */
const EXCLUDE = [/^create\//];

/** Files whose strip markers are applied; every other file is copied byte for byte. */
const TEXT = /\.(md|ya?ml|json|jsonc|js|mjs|ts|tsx|html|css|sh|txt)$|(^|\/)(Dockerfile|Caddyfile)$/;

const STRIP_BEGIN = "create-chlorofil:strip-begin";
const STRIP_END = "create-chlorofil:strip-end";

/** `text` without the marked blocks, markers included; throws on an unclosed block. */
function strip(text, path) {
  const out = [];
  let skipping = false;
  for (const line of text.split("\n")) {
    if (line.includes(STRIP_BEGIN)) skipping = true;
    else if (line.includes(STRIP_END)) skipping = false;
    else if (!skipping) out.push(line);
  }
  if (skipping) throw new Error(`${path}: ${STRIP_BEGIN} without ${STRIP_END}`);
  return out.join("\n");
}

/** The template path of a repo path: `.x` segments become `_x`. */
function templatePath(path) {
  return path
    .split("/")
    .map((segment) => (segment.startsWith(".") ? `_${segment.slice(1)}` : segment))
    .join("/");
}

/** Copies the tracked files into `template/` and returns how many were copied. */
function build() {
  const files = execFileSync("git", ["ls-files", "-z"], { cwd: REPO, encoding: "utf8" })
    .split("\0")
    .filter((path) => path && !EXCLUDE.some((re) => re.test(path)));
  const underscored = files.filter((path) => path.split("/").some((s) => s.startsWith("_")));
  if (underscored.length) {
    throw new Error(`segments starting with "_" would be restored as dotfiles: ${underscored}`);
  }
  rmSync(TEMPLATE, { recursive: true, force: true });
  for (const path of files) {
    const from = join(REPO, path);
    const to = join(TEMPLATE, templatePath(path));
    mkdirSync(dirname(to), { recursive: true });
    if (TEXT.test(path)) writeFileSync(to, strip(readFileSync(from, "utf8"), path));
    else copyFileSync(from, to);
    chmodSync(to, statSync(from).mode & 0o777);
  }
  return files.length;
}

console.error(`create-chlorofil: template/ built from ${build()} tracked files`);
