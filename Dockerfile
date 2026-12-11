# Multi-stage: `dev` is the development container of docker-compose.yml (`web`: source
# bind-mounted; installs node_modules when the lockfile is newer, then runs the Vite dev server on
# :9100); `e2e` runs the checks and the smoke suite on the Playwright image (compose `e2e`);
# `build` builds the app; `serve` is nginx with the production config rendered at start
# (deploy/nginx: env CHLOROFIL_ASSISTANT_UPSTREAM, CHLOROFIL_LISTEN) and no app; `runtime` (the
# default target) adds the build: `docker build -t chlorofil-app .`
# Base images are pinned by digest, the tag kept for reading.

FROM node:24-alpine@sha256:ebfe2f90462722a7a4de65e91990e97fe0d401c70e0e762c5b53302f905ec1c1 AS dev

ARG UID=1001
ARG GID=1001

RUN deluser node 2>/dev/null || true; \
    delgroup node 2>/dev/null || true; \
    addgroup -g ${GID} appuser && \
    adduser -D -u ${UID} -G appuser -h /home/appuser appuser

WORKDIR /app
RUN mkdir -p /app/node_modules && chown -R appuser:appuser /app

USER appuser

EXPOSE 9100
CMD ["sh", "-c", "[ node_modules/.package-lock.json -nt package-lock.json ] || npm ci --no-audit --no-fund; exec npx vite"]


FROM mcr.microsoft.com/playwright:v1.63.0-noble@sha256:eff16c30e6f3f4af0a03fa4b706120d5e9b0891c344a27d64559aff5900a4a27 AS e2e

ARG UID=1001
ARG GID=1001

WORKDIR /repo/chlorofil-app
RUN mkdir -p /repo/chlorofil-app/node_modules /home/e2e && chown -R ${UID}:${GID} /repo /home/e2e

USER ${UID}:${GID}
ENV HOME=/home/e2e

CMD ["sh", "-c", "[ node_modules/.package-lock.json -nt package-lock.json ] || npm ci --no-audit --no-fund; npm run test:e2e"]


FROM node:24-alpine@sha256:ebfe2f90462722a7a4de65e91990e97fe0d401c70e0e762c5b53302f905ec1c1 AS build

WORKDIR /src/chlorofil-app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . ./
RUN npm run build


FROM nginx:1.27-alpine@sha256:65645c7bb6a0661892a8b03b89d0743208a18dd2f3f17a54ef4b76fb8e2f2a10 AS serve

ENV CHLOROFIL_ASSISTANT_UPSTREAM="" \
    CHLOROFIL_LISTEN=80
COPY deploy/nginx/chlorofil.conf.template /etc/nginx/chlorofil.conf.template
COPY --chmod=755 deploy/nginx/render.sh /docker-entrypoint.d/40-chlorofil-conf.sh

EXPOSE 80


FROM serve AS runtime

COPY --from=build /src/chlorofil-app/dist /usr/share/nginx/html
