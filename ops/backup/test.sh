#!/usr/bin/env bash
# Exercises the backup scripts with synthetic data. Needs Docker, nothing else.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=tooling/images/lib.sh
source "$here/../../tooling/images/lib.sh"
work="$(mktemp -d)"
trap 'cleanup; rm -rf "$work"' EXIT

export PG_MAJOR=17 REQUIRED_TABLES="User Organization" FRESHNESS_TABLES="User" STATE_FILE="$work/state"

sql() { docker exec -i "$run_id-db" psql -qAt -v ON_ERROR_STOP=1 -U postgres; }
dump() { docker exec "$run_id-db" pg_dump -U postgres --no-owner --no-acl "$@" postgres; }
passes() { "$here/verify-restore.sh" "$1" >"$work/out" 2>&1 || { cat "$work/out"; echo "expected to pass: $1"; exit 1; }; }
fails() {
  if "$here/verify-restore.sh" "$1" >"$work/out" 2>&1; then echo "expected to fail: $1"; exit 1; fi
  grep -q "$2" "$work/out" || { cat "$work/out"; echo "expected the message: $2"; exit 1; }
}

start_postgres
push_schema
sql <<'SQL'
insert into "Organization" ("id", "orgCode", "name", "updatedAt") values ('o1', 'ORG', 'Example', now());
insert into "User" ("id", "username", "name", "organizationId", "createdAt", "updatedAt")
  select 'u' || n, 'user' || n, 'Person ' || n, 'o1', now() at time zone 'utc', now() from generate_series(1, 100) n;
SQL

step "accepts custom, plain and gzipped dumps"
dump -Fc >"$work/good.dmp"
dump >"$work/good.sql"
gzip -k "$work/good.sql"
passes "$work/good.dmp"
passes "$work/good.sql"
passes "$work/good.sql.gz"
grep -q '^User 100$' "$STATE_FILE"

step "rejects a truncated dump"
head -c "$(($(wc -c <"$work/good.dmp") * 2 / 3))" "$work/good.dmp" >"$work/truncated.dmp"
fails "$work/truncated.dmp" "does not restore cleanly"
: >"$work/empty.dmp"
fails "$work/empty.dmp" "it is empty"

step "rejects a dump that lost rows"
sql <<<'delete from "User" where "id" > '"'u5'"''
dump -Fc >"$work/shrunk.dmp"
fails "$work/shrunk.dmp" "table User went from 100"
grep -q '^User 100$' "$STATE_FILE"

step "rejects old data"
sql <<<"update \"User\" set \"createdAt\" = now() - interval '5 days'"
dump -Fc >"$work/old.dmp"
STATE_FILE="" fails "$work/old.dmp" "hours old"

step "rejects a dump without data"
dump -Fc --schema-only >"$work/schema.dmp"
STATE_FILE="" fails "$work/schema.dmp" "table User is empty"

step "finds and verifies the newest object in a bucket"
start s3 -p 127.0.0.1:0:9000 -e MINIO_ROOT_USER=backup -e MINIO_ROOT_PASSWORD=backup-secret \
  ghcr.io/coollabsio/minio:RELEASE.2025-10-15T17-29-55Z server /data
s3_url="http://$(address s3 9000)"
retry 30 curl -fsS -o /dev/null "$s3_url/minio/health/live"
put() { curl -fsS --user backup:backup-secret --aws-sigv4 aws:amz:us-east-1:s3 -X PUT "$@"; }
put "$s3_url/backups"
put -T "$work/truncated.dmp" "$s3_url/backups/daily/a%20z.dmp"
sleep 1
put -T "$work/good.dmp" "$s3_url/backups/daily/a%20b.dmp"
export BACKUP_S3_ENDPOINT="$s3_url" BACKUP_S3_BUCKET=backups BACKUP_S3_PREFIX=daily/ \
  BACKUP_S3_REGION=us-east-1 BACKUP_S3_ACCESS_KEY=backup BACKUP_S3_SECRET_KEY=backup-secret
"$here/verify-latest.sh"
if BACKUP_S3_PREFIX=weekly/ "$here/verify-latest.sh" 2>"$work/out"; then exit 1; fi
grep -q "no backups found" "$work/out"

step "leaves nothing behind"
[ -z "$(docker ps -aq --filter name=restore-check-)" ]
echo "all backup checks passed"
