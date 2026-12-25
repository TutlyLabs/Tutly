#!/usr/bin/env bash
set -euo pipefail

image="${1:?usage: smoke-web.sh <image>}"
# shellcheck source=tooling/images/lib.sh
source "$(dirname "$0")/lib.sh"
root="$(cd "$(dirname "$0")/../.." && pwd)"

health_is() { [ "$(docker inspect -f '{{.State.Health.Status}}' "$run_id-app")" = "$1" ]; }

start_postgres
start app -p 127.0.0.1:0:3000 \
  -e DATABASE_URL=postgresql://postgres:postgres@db:5432/postgres \
  -e BETTER_AUTH_SECRET=smoke-test-secret-value-0123456789 \
  -e SHUTDOWN_DRAIN_MS=6000 \
  "$image"
url="http://$(address app 3000)"

step "is alive but not ready before the schema is pushed"
retry 30 expect 200 "$url/api/health/live"
expect 503 "$url/api/health/ready"
curl -sS "$url/api/health/ready"
echo
if health_is healthy; then echo "healthy without a schema"; exit 1; fi

step "becomes ready and healthy once the schema is there"
version="$(node -p "require('$root/packages/db/package.json').devDependencies.prisma.replace(/[^0-9.]/g, '')")"
docker run --rm -v "$root/packages/db/prisma:/schema:ro" -w /tmp node:22-alpine \
  npx --yes "prisma@$version" migrate diff --from-empty --to-schema /schema/schema.prisma --script |
  docker exec -i "$run_id-db" psql -q -v ON_ERROR_STOP=1 -U postgres >/dev/null
retry 30 expect 200 "$url/api/health/ready"
retry 30 health_is healthy
expect 200 "$url/sign-in"

step "stays routable but reports not ready during a database outage"
docker pause "$run_id-db" >/dev/null
retry 10 expect 503 "$url/api/health/ready"
expect 200 "$url/api/health/startup"
docker unpause "$run_id-db" >/dev/null
retry 10 expect 200 "$url/api/health/ready"

step "keeps serving while it drains, then exits"
docker kill -s TERM "$run_id-app" >/dev/null
sleep 1
curl -sS "$url/api/health/ready"
echo
expect 503 "$url/api/health/startup"
expect 200 "$url/sign-in"
code="$(timeout 30 docker wait "$run_id-app")"
[ "$code" = 143 ]
