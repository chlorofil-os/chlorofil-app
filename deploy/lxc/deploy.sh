#!/usr/bin/env bash
# Deploys the production build to the LXC container `chlorofil-prod` on host :8080, with the
# assistant proxied to an assistant backend. The build runs in Docker (the compose `nginx` image's
# dist), never with host Node; the nginx config is the image's own,
# deploy/nginx/chlorofil.conf.template rendered by deploy/nginx/render.sh with
# CHLOROFIL_ASSISTANT_UPSTREAM (default http://127.0.0.1:4013: an LXD proxy device to the host's
# loopback, e.g. the framework repo's assistant-dev compose service; empty: no assistant,
# /assistant/ is a 404). deploy/lxc/config.json is the runtime config: the app's assistant endpoint
# at /assistant.
# Usage, from the repo root:
#   deploy/lxc/deploy.sh      (needs lxd, docker)
# Refuses a dirty working tree; the image is also tagged `chlorofil-app:<short SHA>`.
set -euo pipefail

root=$(cd "$(dirname "$0")/../.." && pwd)
name=${CHLOROFIL_LXC:-chlorofil-prod}
image=${CHLOROFIL_LXC_IMAGE:-images:debian/12}
port=${CHLOROFIL_PORT:-8080}
dist="$root/tmp/prod-dist"
upstream=${CHLOROFIL_ASSISTANT_UPSTREAM-http://127.0.0.1:4013}
conf="$root/tmp/prod-nginx.conf"

if [ -n "$(git -C "$root" status --porcelain)" ]; then
  echo "deploy: working tree is dirty; commit or stash first" >&2
  exit 1
fi
sha=$(git -C "$root" rev-parse --short HEAD)

env UID="$(id -u)" GID="$(id -g)" docker compose -f "$root/docker-compose.yml" build nginx
docker tag chlorofil-app:latest "chlorofil-app:$sha"
rm -rf "$dist" && mkdir -p "$root/tmp"
cid=$(docker create "chlorofil-app:$sha")
trap 'docker rm "$cid" >/dev/null 2>&1 || true' EXIT
docker cp "$cid:/usr/share/nginx/html" "$dist" >/dev/null
CHLOROFIL_ASSISTANT_UPSTREAM=$upstream CHLOROFIL_LISTEN=80 \
  sh "$root/deploy/nginx/render.sh" "$root/deploy/nginx/chlorofil.conf.template" "$conf"

if ! lxc info "$name" >/dev/null 2>&1; then
  lxc launch "$image" "$name"
  lxc exec "$name" -- sh -c 'for _ in $(seq 60); do getent hosts deb.debian.org >/dev/null && exit 0; sleep 1; done; exit 1'
fi
lxc exec "$name" -- sh -c 'command -v nginx >/dev/null || { export DEBIAN_FRONTEND=noninteractive; apt-get update -qq && apt-get install -y -qq nginx; }'
lxc exec "$name" -- sh -c 'rm -rf /usr/share/nginx/html && mkdir -p /usr/share/nginx/html && rm -f /etc/nginx/sites-enabled/default'
(cd "$dist" && tar -cf - .) | lxc exec "$name" -- tar -xf - -C /usr/share/nginx/html
lxc file push "$root/deploy/lxc/config.json" "$name/usr/share/nginx/html/config.json"
lxc file push "$conf" "$name/etc/nginx/conf.d/chlorofil.conf"
lxc config device show "$name" | grep -q '^http:' ||
  lxc config device add "$name" http proxy "listen=tcp:0.0.0.0:$port" connect=tcp:127.0.0.1:80
lxc config device show "$name" | grep -q '^agy:' ||
  lxc config device add "$name" agy proxy bind=container listen=tcp:127.0.0.1:4013 connect=tcp:127.0.0.1:4013
lxc exec "$name" -- sh -c 'nginx -t && systemctl reload nginx'
echo "chlorofil-prod: http://localhost:$port/ ($sha)"
