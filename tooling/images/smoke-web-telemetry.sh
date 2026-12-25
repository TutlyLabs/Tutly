#!/usr/bin/env bash
set -euo pipefail

image="${1:?usage: smoke-web-telemetry.sh <image>}"
here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=tooling/images/lib.sh
source "$here/lib.sh"

procedure='api/trpc/users.getPublicProfile?input=%7B%22json%22%3A%7B%22username%22%3A%22leak-canary%22%7D%7D'
web_env=(
  -e DATABASE_URL=postgresql://postgres:postgres@db:5432/postgres
  -e BETTER_AUTH_SECRET=smoke-test-secret-value-0123456789
)

start_postgres
push_schema
start backend --network-alias backend -p 127.0.0.1:0:9090 -p 127.0.0.1:0:3200 -p 127.0.0.1:0:4318 \
  grafana/otel-lgtm:latest
start app -p 127.0.0.1:0:3000 "${web_env[@]}" \
  -e OTEL_EXPORTER_OTLP_ENDPOINT=http://backend:4318 \
  -e OTEL_TRACES_SAMPLER_ARG=1 \
  -e OTEL_METRIC_EXPORT_INTERVAL=5000 \
  "$image"
start unreachable -p 127.0.0.1:0:3000 "${web_env[@]}" \
  -e OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:9 \
  -e OTEL_TRACES_SAMPLER_ARG=1 \
  "$image"

step "serves requests while exporting"
retry 60 expect 405 "http://$(address backend 4318)/v1/traces"
retry 30 expect 200 "http://$(address app 3000)/sign-in"
for _ in $(seq 1 40); do
  expect 200 "http://$(address app 3000)/$procedure"
  expect 401 "http://$(address app 3000)/api/trpc/courses.getAllCourses"
  sleep 0.5
done

step "serves requests when the endpoint is unreachable"
retry 30 expect 200 "http://$(address unreachable 3000)/sign-in"
for _ in $(seq 1 20); do expect 200 "http://$(address unreachable 3000)/$procedure"; done

step "the backend received usable metrics and traces"
PROMETHEUS="http://$(address backend 9090)" TEMPO="http://$(address backend 3200)" \
  node "$here/check-telemetry.mjs"
