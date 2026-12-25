#!/usr/bin/env bash
# Replaces the replicas of a compose service one at a time, without downtime.
# If a new replica does not become healthy, it is removed and nothing else changes.
set -euo pipefail

usage() {
  cat <<'TEXT'
usage: update.sh <service>

Pull or build the new image first. Pass compose options through the usual
COMPOSE_FILE and COMPOSE_PROJECT_NAME variables.

environment:
  HEALTHY_TIMEOUT  seconds to wait for a new replica (default 180)
  SETTLE_SECONDS   pause after each swap, so the proxy sees it (default 5)
TEXT
}

if [ $# -ne 1 ] || [ "$1" = "--help" ]; then
  usage
  exit 2
fi

service="$1"
timeout="${HEALTHY_TIMEOUT:-180}"
settle="${SETTLE_SECONDS:-5}"

ids() { docker compose ps -q "$service" | sort; }
health() { docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$1"; }

old="$(ids)"
[ -n "$old" ] || { echo "$service is not running; start it with docker compose up" >&2; exit 1; }
count="$(printf '%s\n' "$old" | wc -l | tr -d ' ')"

step=0
for replaced in $old; do
  step=$((step + 1))
  before="$(ids)"
  docker compose up -d --no-deps --no-recreate --no-build --scale "$service=$((count + 1))" "$service" >/dev/null 2>&1
  new="$(comm -13 <(printf '%s\n' "$before") <(ids))"
  [ -n "$new" ] || { echo "no new replica was started" >&2; exit 1; }

  waited=0
  until [ "$(health "$new")" = healthy ]; do
    state="$(health "$new")"
    if [ "$state" = none ]; then
      echo "the image has no health check, so an update cannot be verified" >&2
      docker rm -fv "$new" >/dev/null
      exit 1
    fi
    if [ "$state" = unhealthy ] || [ "$waited" -ge "$timeout" ]; then
      echo "the new replica is not healthy; keeping the previous version. Its last output:" >&2
      docker logs --tail 20 "$new" >&2 || true
      docker rm -fv "$new" >/dev/null
      exit 1
    fi
    sleep 1
    waited=$((waited + 1))
  done
  sleep "$settle"

  grace="$(docker inspect -f '{{if .Config.StopTimeout}}{{.Config.StopTimeout}}{{else}}40{{end}}' "$replaced")"
  docker stop -t "$grace" "$replaced" >/dev/null
  docker rm -v "$replaced" >/dev/null
  echo "replaced $step of $count"
done
