#!/usr/bin/env bash
# Rolls a stand-in web service, described by docker-compose.prod.yml, under load.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
work="$(mktemp -d)"
project="rolling-test-$$"
port="${TEST_PORT:-18080}"
network="$project"

cat >"$work/server.mjs" <<'JS'
import http from "node:http";
const version = process.env.VERSION;
let draining = false;
const server = http.createServer((req, res) => {
  if (req.url.startsWith("/api/health")) {
    res.statusCode = draining || version === "broken" ? 503 : 200;
    return res.end();
  }
  setTimeout(() => res.end(version), 100);
}).listen(3000);
process.on("SIGTERM", () => {
  draining = true;
  setTimeout(() => server.close(() => process.exit(0)), 8_000);
});
JS
cat >"$work/Dockerfile" <<'DOCKER'
FROM node:22-alpine
ARG VERSION
ENV VERSION=$VERSION
COPY server.mjs /
HEALTHCHECK --interval=1s --timeout=1s --retries=3 CMD wget -qO- http://127.0.0.1:3000/api/health/startup || exit 1
CMD ["node", "/server.mjs"]
DOCKER
cat >"$work/override.yml" <<YAML
services:
  proxy:
    command: !override
      - --entrypoints.web.address=:80
      - --providers.docker.exposedbydefault=false
      - --providers.docker.network=$network
      - --providers.docker.constraints=Label(\`com.docker.compose.project\`,\`$project\`)
networks:
  app_network:
    name: $network
YAML

export COMPOSE_FILE="$root/docker-compose.prod.yml:$work/override.yml"
export COMPOSE_PROJECT_NAME="$project" WEB_IMAGE="$project:live" WEB_PORT="$port" SETTLE_SECONDS=4

cleanup() {
  docker compose rm -fsv proxy web >/dev/null 2>&1 || true
  docker network rm "$network" >/dev/null 2>&1 || true
  docker image rm "$project:live" "$project:v1" "$project:v2" "$project:broken" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

for version in v1 v2 broken; do
  docker build -q --build-arg VERSION="$version" -t "$project:$version" "$work" >/dev/null
done
use() { docker tag "$project:$1" "$project:live"; }
get() { curl -fsS --max-time 5 "http://127.0.0.1:$port/"; }

docker network create "$network" >/dev/null
use v1
docker compose up -d --no-build proxy web >/dev/null 2>&1
for _ in $(seq 1 60); do get >/dev/null 2>&1 && break; sleep 1; done
[ "$(docker compose ps -q web | wc -l)" -eq 2 ]

echo "==> a healthy update drops nothing"
use v2
touch "$work/run"
for client in 1 2 3 4; do
  (while [ -f "$work/run" ]; do get >>"$work/seen.$client" 2>>"$work/errors" || echo failed >>"$work/errors"; echo >>"$work/seen.$client"; done) &
done
"$root/ops/rolling/update.sh" web
rm "$work/run"
wait
if [ -s "$work/errors" ]; then sort "$work/errors" | uniq -c; exit 1; fi
cat "$work"/seen.* | sort | uniq -c
[ "$(get)" = v2 ]
[ "$(docker compose ps -q web | wc -l)" -eq 2 ]

echo "==> a broken update leaves the running version alone"
use broken
before="$(docker compose ps -q web | sort)"
if "$root/ops/rolling/update.sh" web 2>/dev/null; then exit 1; fi
[ "$(docker compose ps -q web | sort)" = "$before" ]
[ "$(get)" = v2 ]
echo "rolling update checks passed"
