#!/bin/sh
# Renders deploy/nginx/chlorofil.conf.template, the one nginx config of the production build.
# POSIX sh and sed only, so the same script runs in the nginx image and on
# the deploy host.
#   render.sh <template> [out]   renders to `out` (default stdout)
#   render.sh                    the Docker image's /docker-entrypoint.d/ hook: renders
#                                /etc/nginx/chlorofil.conf.template to /etc/nginx/conf.d/default.conf
# Env: CHLOROFIL_ASSISTANT_UPSTREAM  http(s) origin /assistant/ proxies to, prefix stripped
#                                    (e.g. http://127.0.0.1:4013); empty: /assistant/ is a 404
#      CHLOROFIL_LISTEN              listen port (default 80)
set -eu

if [ $# -eq 0 ]; then
  template=/etc/nginx/chlorofil.conf.template
  out=/etc/nginx/conf.d/default.conf
else
  template=$1
  out=${2:--}
fi
upstream=${CHLOROFIL_ASSISTANT_UPSTREAM:-}
upstream=${upstream%/}
listen=${CHLOROFIL_LISTEN:-80}

case $listen in
  '' | *[!0-9]*)
    echo "render.sh: CHLOROFIL_LISTEN must be a port number, got '$listen'" >&2
    exit 1
    ;;
esac

if [ -z "$upstream" ]; then
  drop='/# assistant:proxy/,/# assistant:none/d'
elif printf '%s\n' "$upstream" | grep -Eq '^https?://[]A-Za-z0-9._~:@[-]+(/[A-Za-z0-9._~/-]*)?$'; then
  drop='/# assistant:none/,/# assistant:end/d'
else
  echo "render.sh: CHLOROFIL_ASSISTANT_UPSTREAM must be an http(s) URL, got '$upstream'" >&2
  exit 1
fi

render() {
  sed -e "$drop" \
    -e "s|\${CHLOROFIL_LISTEN}|$listen|g" \
    -e "s|\${CHLOROFIL_ASSISTANT_UPSTREAM}|$upstream|g" \
    "$template"
}

if [ "$out" = - ]; then
  render
else
  render >"$out"
  echo "render.sh: $out (assistant upstream: ${upstream:-none}, listen $listen)"
fi
