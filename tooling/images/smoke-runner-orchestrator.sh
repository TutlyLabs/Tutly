#!/usr/bin/env bash
set -euo pipefail

image="${1:?usage: smoke-runner-orchestrator.sh <image>}"
name="smoke-runner-orchestrator-$$"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT

docker run -d --name "$name" -p 127.0.0.1:0:3010 \
  -e USE_DOCKER=false \
  -e TEST_RUNNER_SECRET=smoke-test-secret-value \
  -e WEB_BASE_URL=http://127.0.0.1:9 \
  -e DATABASE_URL=postgresql://nobody:nothing@127.0.0.1:9/none \
  "$image" >/dev/null

address="$(docker port "$name" 3010/tcp | head -n 1)"
for attempt in $(seq 1 30); do
  if curl -fsS --max-time 2 "http://$address/health"; then
    echo
    break
  fi
  if [ "$attempt" = 30 ]; then
    docker logs "$name"
    echo "orchestrator did not become healthy"
    exit 1
  fi
  sleep 1
done

docker logs "$name" 2>/dev/null | node -e '
  const lines = require("node:fs").readFileSync(0, "utf8").trim().split("\n");
  for (const line of lines) JSON.parse(line);
  console.log(`${lines.length} log lines, all JSON`);
'
