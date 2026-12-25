#!/usr/bin/env bash
set -euo pipefail

image="${1:?usage: smoke-video-worker.sh <image>}"
# shellcheck source=tooling/images/lib.sh
source "$(dirname "$0")/lib.sh"

start_postgres
start redis --network-alias redis redis:7-alpine
start app -p 127.0.0.1:0:4400 \
  -e WORKER_SECRET=smoke-test-secret-value \
  -e DATABASE_URL=postgresql://postgres:postgres@db:5432/postgres \
  -e REDIS_URL=redis://redis:6379 \
  -e AWS_BUCKET_NAME=smoke -e AWS_ACCESS_KEY=smoke -e AWS_SECRET_KEY=smoke \
  -e AWS_S3_PUBLIC_URL=http://127.0.0.1:9 \
  "$image"
url="http://$(address app 4400)/health"

step "starts and becomes ready"
retry 30 expect 200 "$url/ready"

step "is alive but not ready while redis is unreachable"
docker pause "$run_id-redis" >/dev/null
retry 10 expect 503 "$url/ready"
expect 200 "$url/live"
docker unpause "$run_id-redis" >/dev/null
retry 10 expect 200 "$url/ready"

step "stops cleanly on SIGTERM"
docker stop -t 20 "$run_id-app" >/dev/null
[ "$(docker inspect -f '{{.State.ExitCode}}' "$run_id-app")" = 0 ]
