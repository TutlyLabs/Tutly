#!/usr/bin/env bash
# Signs in through the built image, so password hashing is proven on the
# platform it runs on, native modules included. data-format.json says which
# hashes this version must read and write: 1 is bcrypt, 2 is Argon2id.
set -euo pipefail

image="${1:?usage: smoke-web-sign-in.sh <image>}"
here="$(cd "$(dirname "$0")" && pwd)"
format() { node -p "require('$here/../github/deploy/data-format.json').$1"; }
reads="$(format reads)"
writes="$(format writes)"
case "$reads$writes" in
  *[!0-9]*) echo "data-format.json is not valid: reads $reads, writes $writes" && exit 1 ;;
esac

# shellcheck source=tooling/images/lib.sh
source "$here/lib.sh"

password=smoke-password-1
# shellcheck disable=SC2016
bcrypt_hash='$2b$10$ezl20kr4HzpHeRMi14HkVuhokpJ5J55ndUZ92YEBFudHj8r7Zo6SC'
# shellcheck disable=SC2016
argon2_hash='$argon2id$v=19$m=19456,t=2,p=1$a47HpFdvs+YzN5P1tzj75g$R3lBgkyrXgN2IRFdo4A+BA3AgIVB9iXCC4D42FDulYQ'

sql() { docker exec -i "$run_id-db" psql -XqAt -v ON_ERROR_STOP=1 -U postgres "$@"; }
# add_account <name> <hash>
add_account() {
  sql -v name="$1" -v hash="$2" <<'SQL'
insert into "User" ("id", "username", "name", "email", "organizationId", "isEmailVerified", "updatedAt")
  values (:'name', :'name', 'Smoke', :'name' || '@example.com', 'smoke', true, now());
insert into account ("id", "accountId", "providerId", "userId", "password", "updatedAt")
  values (:'name', :'name', 'credential', :'name', :'hash', now());
SQL
}
# scheme <name>, printing 2b or argon2id
scheme() { sql -c "select split_part(password, '$', 2) from account where id = '$1'"; }
has_scheme() { [ "$(scheme "$1")" = "$2" ]; }
# sign_in <name> <password>, printing the HTTP status
sign_in() {
  curl -sS -o "$work/body" -w '%{http_code}' --max-time 20 \
    -X POST "$url/api/auth/sign-in/email" \
    -H 'content-type: application/json' -H 'origin: http://localhost:3000' \
    -d "{\"email\":\"$1@example.com\",\"password\":\"$2\"}"
}
check() {
  if [ "$2" != "$3" ]; then
    echo "$1: expected $2, got $3"
    head -c 500 "$work/body" && echo
    exit 1
  fi
  echo "  $1: $3"
}

work="$(mktemp -d)"
trap 'cleanup; rm -rf "$work"' EXIT
start_postgres
push_schema
sql -c "insert into \"Organization\" (\"id\", \"orgCode\", \"name\", \"updatedAt\") values ('smoke', 'SMOKE', 'Smoke', now())"
add_account bcrypt "$bcrypt_hash"
add_account argon2 "$argon2_hash"
start app -p 127.0.0.1:0:3000 \
  -e DATABASE_URL=postgresql://postgres:postgres@db:5432/postgres \
  -e BETTER_AUTH_SECRET=smoke-test-secret-value-0123456789 \
  "$image"
url="http://$(address app 3000)"
retry 30 expect 200 "$url/sign-in"

echo "data format: reads $reads, writes $writes"

# The app allows three attempts in ten seconds.
step "an existing bcrypt account signs in, and a wrong password does not"
check "wrong password" 401 "$(sign_in bcrypt wrong-password-1)"
check "right password" 200 "$(sign_in bcrypt "$password")"

if [ "$reads" -ge 2 ]; then
  step "an Argon2id account signs in with the native module inside the image"
  check "right password" 200 "$(sign_in argon2 "$password")"
fi

if [ "$writes" -ge 2 ]; then
  step "signing in upgraded the bcrypt hash"
  retry 10 has_scheme bcrypt argon2id
fi
sleep 11

if [ "$writes" -lt 2 ]; then
  step "signing in left the bcrypt hash alone, so the previous version can still read it"
  check "stored scheme" 2b "$(scheme bcrypt)"
fi

step "sign-in still works with whatever is stored now"
check "right password" 200 "$(sign_in bcrypt "$password")"
if [ "$reads" -ge 2 ]; then
  check "wrong password" 401 "$(sign_in argon2 wrong-password-1)"
fi
