#!/usr/bin/env bash
# Signs in through the built image, so password hashing is proven on the
# platform it runs on, native modules included.
set -euo pipefail

image="${1:?usage: smoke-web-sign-in.sh <image>}"
here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=tooling/images/lib.sh
source "$here/lib.sh"

email=smoke@example.com
password=smoke-password-1
# shellcheck disable=SC2016
bcrypt_hash='$2b$10$ezl20kr4HzpHeRMi14HkVuhokpJ5J55ndUZ92YEBFudHj8r7Zo6SC'

sql() { docker exec -i "$run_id-db" psql -XqAt -v ON_ERROR_STOP=1 -U postgres "$@"; }
stored_hash() { sql -c "select password from account where id = 'smoke-credential'"; }
# sign_in <password>, printing the HTTP status
sign_in() {
  curl -sS -o "$work/body" -w '%{http_code}' --max-time 20 \
    -X POST "$url/api/auth/sign-in/email" \
    -H 'content-type: application/json' -H 'origin: http://localhost:3000' \
    -d "{\"email\":\"$email\",\"password\":\"$1\"}"
}
check() {
  if [ "$2" != "$3" ]; then
    echo "$1: expected $2, got $3"
    head -c 500 "$work/body"
    exit 1
  fi
  echo "  $1: $3"
}

work="$(mktemp -d)"
trap 'cleanup; rm -rf "$work"' EXIT
start_postgres
push_schema
sql -v email="$email" -v hash="$bcrypt_hash" <<'SQL'
insert into "Organization" ("id", "orgCode", "name", "updatedAt") values ('smoke', 'SMOKE', 'Smoke', now());
insert into "User" ("id", "username", "name", "email", "organizationId", "isEmailVerified", "updatedAt")
  values ('smoke', 'smoke', 'Smoke', :'email', 'smoke', true, now());
insert into account ("id", "accountId", "providerId", "userId", "password", "updatedAt")
  values ('smoke-credential', 'smoke', 'credential', 'smoke', :'hash', now());
SQL
start app -p 127.0.0.1:0:3000 \
  -e DATABASE_URL=postgresql://postgres:postgres@db:5432/postgres \
  -e BETTER_AUTH_SECRET=smoke-test-secret-value-0123456789 \
  "$image"
url="http://$(address app 3000)"
retry 30 expect 200 "$url/sign-in"

step "an existing bcrypt account signs in, and a wrong password does not"
check "wrong password" 401 "$(sign_in wrong-password-1)"
check "right password" 200 "$(sign_in "$password")"

if grep -q '"@node-rs/argon2"' "$here/../../packages/auth/package.json"; then
  step "the hash was upgraded by the native module inside the image"
  retry 10 sh -c "docker exec $run_id-db psql -XqAt -U postgres -c \"select password from account where id = 'smoke-credential'\" | grep -q '^\\\$argon2id\\\$'"
fi

step "the account still signs in with whatever is stored now"
echo "  scheme: $(stored_hash | cut -d'$' -f2)"
# The app allows three attempts in ten seconds.
sleep 11
check "right password" 200 "$(sign_in "$password")"
