# @chlorofil-os/create-chlorofil

Scaffolds a new [ChloroFilOS](https://github.com/chlorofil-os/chlorofil) application from the
[chlorofil-app](https://github.com/chlorofil-os/chlorofil-app) starter. The template ships inside
the package; nothing is downloaded.

## Usage

```sh
npm create @chlorofil-os/chlorofil my-app
npm create @chlorofil-os/chlorofil my-app -- --name @acme/workspace --force
```

`create-chlorofil [dir] [--name <pkg-name>] [--force]`:

- `dir`: the target directory; asked for when missing and stdin is a terminal.
- `--name`: the `package.json` name; default the directory name made npm-valid.
- `--force`: write into a non-empty directory (files of the same name are overwritten).

It copies the template, restores its dotfiles, sets `name`, `version` 0.1.0 and an empty
`description` in `package.json` (and the lockfile), drops `repository`, `homepage` and `bugs`,
sets the title in `index.html` and `public/manifest.webmanifest` (from the name: `my-app` →
`My App`), and runs `git init` when git is available and the directory is not inside a work tree.

## How the template is built

`prepack` runs `scripts/build-template.mjs`: the repository's tracked files (`git ls-files`)
except `create/`, copied into the gitignored `template/`. Lines between
`create-chlorofil:strip-begin` and `create-chlorofil:strip-end` markers are dropped (this
package's CI step and publish job, its docs). Path segments starting with `.` are stored as `_`
(npm drops or rewrites dotfiles such as `.gitignore`); the CLI turns them back.

`node scripts/smoke.mjs <out-dir> [--install]` packs the package, scaffolds `<out-dir>/my-app`
from the tarball and checks it; `--install` also runs `npm install` and `npm run check` there.

## Publish

A `v*` tag on the public repository runs the CI `publish` job: `npm stage publish` here through
npm trusted publishing, then the staged version is approved on npmjs.com. The version is
`version` in this `package.json`.
