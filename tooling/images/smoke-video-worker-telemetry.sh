#!/usr/bin/env bash
# Follows one job from the request that enqueued it to the telemetry backend.
set -euo pipefail

image="${1:?usage: smoke-video-worker-telemetry.sh <image>}"
# shellcheck source=tooling/images/lib.sh
source "$(dirname "$0")/lib.sh"
trace_id=0af7651916cd43dd8448eb211c80319c

start_postgres
start redis --network-alias redis redis:7-alpine
start backend --network-alias backend -p 127.0.0.1:0:9090 -p 127.0.0.1:0:3200 -p 127.0.0.1:0:4318 \
  grafana/otel-lgtm:latest
start app -p 127.0.0.1:0:4400 \
  -e WORKER_SECRET=smoke-test-secret-value \
  -e DATABASE_URL=postgresql://postgres:postgres@db:5432/postgres \
  -e REDIS_URL=redis://redis:6379 \
  -e AWS_BUCKET_NAME=smoke -e AWS_ACCESS_KEY=smoke -e AWS_SECRET_KEY=smoke \
  -e AWS_S3_PUBLIC_URL=http://127.0.0.1:9 \
  -e OTEL_EXPORTER_OTLP_ENDPOINT=http://backend:4318 \
  -e OTEL_TRACES_SAMPLER_ARG=0 \
  -e OTEL_METRIC_EXPORT_INTERVAL=5000 \
  "$image"
retry 60 expect 405 "http://$(address backend 4318)/v1/traces"
retry 30 expect 200 "http://$(address app 4400)/health/ready"

step "runs a job, which fails because its video does not exist"
curl -fsS -X POST "http://$(address app 4400)/enqueue" \
  -H 'content-type: application/json' \
  -H 'x-worker-secret: smoke-test-secret-value' \
  -H "traceparent: 00-$trace_id-b7ad6b7169203331-01" \
  -d '{"videoId":"missing","rawObjectKey":"leak-canary.mp4"}'
echo

metric() {
  curl -fsS --get "http://$(address backend 9090)/api/v1/query" --data-urlencode "query=$1" |
    grep -q '"value":'
}
trace() { curl -fsS "http://$(address backend 3200)/api/traces/$trace_id" 2>/dev/null; }
has_job_span() { trace | grep -q 'job video-transcode'; }

step "reports the outcome, the queue, and a span in the caller's trace"
retry 40 metric 'worker_job_duration_seconds_count{queue="video-transcode",outcome="error"} > 0'
retry 20 metric 'worker_queue_jobs{queue="video-transcode",state="waiting"}'
retry 40 has_job_span
if trace | grep -q leak-canary; then echo "job data leaked into the trace"; exit 1; fi
