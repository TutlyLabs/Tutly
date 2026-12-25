#!/usr/bin/env bash
# Two replicas behind a proxy, updated one at a time and then crashed, under load.
set -euo pipefail

image="${1:?usage: smoke-web-rolling.sh <image>}"
here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=tooling/images/lib.sh
source "$here/lib.sh"
work="$(mktemp -d)"
trap 'cleanup; rm -rf "$work"' EXIT

# replica <name> <version>
replica() {
  start "$1" --cpuset-cpus 0,1 \
    -e APP_VERSION="$2" \
    -e DATABASE_URL=postgresql://postgres:postgres@db:5432/postgres \
    -e BETTER_AUTH_SECRET=smoke-test-secret-value-0123456789 \
    -l traefik.enable=true \
    -l smoke="$run_id" \
    -l 'traefik.http.routers.web.rule=PathPrefix(`/`)' \
    -l traefik.http.routers.web.middlewares=web-retry \
    -l traefik.http.middlewares.web-retry.retry.attempts=5 \
    -l traefik.http.middlewares.web-retry.retry.initialinterval=500ms \
    -l traefik.http.services.web.loadbalancer.server.port=3000 \
    -l traefik.http.services.web.loadbalancer.healthcheck.path=/api/health/ready \
    -l traefik.http.services.web.loadbalancer.healthcheck.interval=3s \
    -l traefik.http.services.web.loadbalancer.healthcheck.timeout=2s \
    -l traefik.http.services.web.loadbalancer.sticky.cookie.name=replica \
    "$image"
}
is_healthy() { [ "$(docker inspect -f '{{.State.Health.Status}}' "$run_id-$1")" = healthy ]; }

# Traffic runs while the given command does.
under_load() {
  local out="$1"
  shift
  mkfifo "$work/stop"
  node "$here/load.mjs" "$url" <"$work/stop" >"$out" &
  local load=$!
  exec 9>"$work/stop"
  sleep 3
  "$@"
  sleep 3
  exec 9>&-
  wait "$load"
  rm "$work/stop"
  cat "$out"
}
# assert <file> <javascript condition on r>
assert() {
  node -e '
    const r = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
    if (!eval(process.argv[2])) { console.error("expected: " + process.argv[2]); process.exit(1); }
  ' "$1" "$2"
}

start_postgres
push_schema
start proxy -p 127.0.0.1:0:80 -v /var/run/docker.sock:/var/run/docker.sock:ro traefik:v3.6 \
  --entrypoints.web.address=:80 \
  --serverstransport.forwardingtimeouts.dialtimeout=1s \
  --providers.docker.exposedbydefault=false \
  --providers.docker.network="$network" \
  --providers.docker.constraints="Label(\`smoke\`,\`$run_id\`)"
url="http://$(address proxy 80)"

step "one replica"
replica a1 v1
retry 40 is_healthy a1
retry 20 expect 200 "$url/api/health/ready"
under_load "$work/one" sleep 6
assert "$work/one" 'r.failed === 0'

step "two replicas share the traffic"
replica b1 v1-b
retry 40 is_healthy b1
sleep 3
under_load "$work/two" sleep 6
assert "$work/two" 'r.failed === 0 && r.versions["v1"] > 0 && r.versions["v1-b"] > 0'

step "a rolling update drops nothing"
update() {
  for name in a b; do
    replica "${name}2" v2
    retry 40 is_healthy "${name}2"
    docker stop -t 40 "$run_id-${name}1" >/dev/null
  done
}
under_load "$work/rolling" update
assert "$work/rolling" 'r.failed === 0 && r.versions["v1"] > 0 && r.versions["v2"] > 0'

step "a crashed replica costs only the requests it was handling"
under_load "$work/crash" docker kill "$run_id-a2"
assert "$work/crash" 'r.failed <= 24 && r.ok > 200'
expect 200 "$url/sign-in"
