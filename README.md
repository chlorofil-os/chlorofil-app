# chlorofil-app

The application starter for [ChloroFilOS](https://github.com/chlorofil-os/chlorofil), a
multi-card workspace framework. It relates to the framework the way `laravel/laravel` relates to
`laravel/framework`: a thin app that depends on the `@chlorofil-os/*` packages by version and holds
only your own code. It ships the React shell with the built-in card types, one example card type
(`counter`), local workspaces (New workspace in the workspace menu) with a small first-run seed,
and a hosted build (nginx image, Caddy TLS proxy, LXC deploy, PWA).

Use it as a template: create your repository from it, rename it in `package.json`,
`index.html` and `public/manifest.webmanifest`, then replace the example type and the seed.

<!-- create-chlorofil:strip-begin -->
## Create a new app

`@chlorofil-os/create-chlorofil` ([create/](create/README.md)) scaffolds a new app from this
starter; the template ships inside the package:

```sh
npm create @chlorofil-os/chlorofil my-app     # -- --name <pkg-name>, -- --force
cd my-app
npm install
npm run dev
```

It names the package after the directory (version 0.1.0), titles `index.html` and the PWA
manifest, and runs `git init` when git is available. Alternatively, "Use this template" on the
GitHub repository page creates a repository from it directly; rename it by hand as below.

<!-- create-chlorofil:strip-end -->
## Prerequisites

- Docker. Node and Playwright run in containers here; on a host with Node 24.18+ the plain `npm`
  commands work as well.

The `@chlorofil-os/*` packages come from npm; no registry setup or token is needed.

## Getting started

```sh
npm install
npm run dev          # Vite dev server on http://localhost:9100
```

With Docker compose instead (copy the port overrides once):

```sh
cp docker-compose.override.example.yml docker-compose.override.yml
UID=$(id -u) GID=$(id -g) docker compose up -d web          # dev server http://localhost:9100
docker compose run --rm e2e npm run check                   # lint, prettier, tsc + build
docker compose run --rm e2e                                 # smoke suite
```

npm scripts: `dev`, `build` (`tsc -b` + Vite), `preview`, `lint`, `format`, `format:check`,
`check` (lint + Prettier check + build), `test:e2e` (the browser suites; `npx playwright install
chromium` once outside the compose `e2e` image; `E2E_HEADED=1` shows the browser).

## Project structure

```text
chlorofil-app/
├── index.html               the page; mounts src/main.tsx into #root
├── src/
│   ├── main.tsx             registers the app's card types, then mountChlorofil(...)
│   ├── seed.ts              the first-run workspace, built through registry tool calls
│   ├── types/
│   │   ├── counter.ts       the example card type: data, summary, action, views
│   │   └── CounterViews.tsx its React views (thumbnail and full)
│   └── index.css            the Tailwind directives only
├── public/                  PWA: manifest, icons, service worker (sw.js)
├── e2e/                     smoke suite (smoke.mjs) and its runner (run.mjs, lib.mjs)
├── deploy/                  nginx config template + render.sh, Caddyfile, LXC deploy
├── Dockerfile               dev, e2e, build, serve and runtime stages
├── docker-compose.yml       web (dev server), e2e, nginx (production image), proxy (Caddy)
└── tailwind.config.js       the chlorofil preset from @chlorofil-os/react
```

Everything framework-side comes from the packages' public exports: `@chlorofil-os/core` (models,
the card-type registry, the plugin API, `browser/*` modules) and `@chlorofil-os/react`
(`mountChlorofil`, `fromReact`, the storage factories and workspace directories, the Tailwind
preset and `theme.css`).
ESLint refuses imports of a package's `dist/` files.

## Adding a card type

1. Create `src/types/<name>.ts` with a `CardTypeDef` (`@chlorofil-os/core`): `type`, `label`,
   `icon` (a lucide name or inline SVG), `defaultData`, `isValid`, `acceptsChildren`, `summarize`
   (the tile's text and rollup `facts`), optional `actions` (each one a tool the views, the
   palette and the assistant call), and `views: { thumbnail, full }`. `counter.ts` is the model.
2. Write the views as React components taking `{ ctx }` and wrap them with `fromReact`
   (`@chlorofil-os/react`). Style them with Tailwind classes on the theme tokens (`bg-card`,
   `text-muted-foreground`, `bg-primary`, …); change data through `ctx.callAction` or
   `ctx.setData`.
3. Register it in `src/main.tsx` with `registerCardType(...)` before `mountChlorofil`.
4. Optionally create cards of it in `src/seed.ts`. The seed only runs on an empty workspace; clear
   the site data (or the `chlorofil-app:*` localStorage keys) to see a changed seed. Device
   preferences such as the theme stay on `chlorofil:device`.

The full card-type contract (placement rules, the read provision, iframe app types) is in the
framework's [docs/plugin-api.md](https://github.com/chlorofil-os/chlorofil/blob/main/docs/plugin-api.md)
and [docs/getting-started.md](https://github.com/chlorofil-os/chlorofil/blob/main/docs/getting-started.md).
The mount options (`directory`, `backend`, `rootType`, `builtInTypes: false`, `layout`, `chrome`,
`strings`, `assistant`, …) are listed there too.

## Deploy

- **Image**: `docker build -t chlorofil-app .` (Dockerfile `runtime`: the build served by nginx
  with [deploy/nginx/chlorofil.conf.template](deploy/nginx/chlorofil.conf.template), rendered at
  start by [render.sh](deploy/nginx/render.sh): `CHLOROFIL_LISTEN`,
  `CHLOROFIL_ASSISTANT_UPSTREAM`). Target `serve` is the nginx config without an app.
- **Compose**: `UID=$(id -u) GID=$(id -g) docker compose up -d --build nginx proxy`: the image
  behind Caddy ([deploy/caddy/Caddyfile](deploy/caddy/Caddyfile): `CHLOROFIL_DOMAIN`,
  `CHLOROFIL_TLS`, default Caddy's local CA), on https://localhost:8443 with the override file.
- **LXC**: `deploy/lxc/deploy.sh` from the repo root builds the compose
  `nginx` image and deploys its dist to the container `chlorofil-prod`, host :8080.
- **Runtime config**: `config.json` beside `index.html`, per deployment, not in the build. The
  app reads `{ "assistant": { "endpoint": { "baseUrl", "workspaceId" } } }` from it to turn on the
  assistant ([deploy/lxc/config.json](deploy/lxc/config.json): `/assistant`, which nginx proxies
  to `CHLOROFIL_ASSISTANT_UPSTREAM`). Without the file the app runs without an assistant.
- **PWA**: production builds register `public/sw.js`, which precaches the build's assets
  (`sw-precache.js`, written by `vite.config.ts`).

## CI

[.github/workflows/ci.yml](.github/workflows/ci.yml) installs, then runs `check`, the Docker
builds and the smoke suite.

[.github/dependabot.yml](.github/dependabot.yml) updates npm and GitHub Actions weekly.

## License

MIT, see [LICENSE](LICENSE).
