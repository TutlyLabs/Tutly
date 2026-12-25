#!/usr/bin/env bash
set -euo pipefail

image="${1:?usage: smoke-playgrounds.sh <image>}"
# shellcheck source=tooling/images/lib.sh
source "$(dirname "$0")/lib.sh"

start app -p 127.0.0.1:0:8080 -e SHUTDOWN_DRAIN_MS=3000 "$image"
url="http://$(address app 8080)"

step "starts and becomes ready"
retry 30 expect 200 "$url/health/ready"
expect 200 "$url/health/live"
expect 200 "$url/playground"

step "reports draining on SIGTERM, then exits cleanly"
docker kill -s TERM "$run_id-app" >/dev/null
sleep 1
expect 503 "$url/health/ready"
expect 200 "$url/health/live"
[ "$(timeout 20 docker wait "$run_id-app")" = 0 ]

step "logs JSON only"
docker logs "$run_id-app" 2>&1 | node -e '
  const lines = require("node:fs").readFileSync(0, "utf8").trim().split("\n");
  for (const line of lines) JSON.parse(line);
'
