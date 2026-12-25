#!/usr/bin/env bash
# Runs the post-deploy smoke tests against an image before it is deployed.
set -euo pipefail

image="${1:?usage: smoke-web-deploy-checks.sh <image>}"
here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=tooling/images/lib.sh
source "$here/lib.sh"

start_postgres
push_schema
start app -p 127.0.0.1:0:3000 \
  -e DATABASE_URL=postgresql://postgres:postgres@db:5432/postgres \
  -e BETTER_AUTH_SECRET=smoke-test-secret-value-0123456789 \
  "$image"
url="http://$(address app 3000)"
retry 30 expect 200 "$url/sign-in"
node "$here/../github/deploy/smoke-cli.mjs" "$url"
