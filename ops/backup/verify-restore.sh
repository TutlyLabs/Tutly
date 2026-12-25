#!/usr/bin/env bash
# Restores a database dump into a throwaway container and checks the result.
set -euo pipefail

usage() {
  cat <<'TEXT'
usage: verify-restore.sh <dump>

<dump> is a pg_dump file in custom (-Fc) or plain SQL format, optionally gzipped.
The restore runs in a new container with no network, which is always removed.

environment:
  PG_MAJOR          Postgres major version of the source database (default 18)
  REQUIRED_TABLES   tables that must have rows, space separated
  FRESHNESS_TABLES  tables whose newest "createdAt" shows the age of the data
  MAX_AGE_HOURS     fail if the newest row is older than this (default 48, 0 = skip)
  MAX_DROP_PERCENT  fail if a required table shrank more than this since the last
                    good run (default 20)
  STATE_FILE        where row counts of the last good run are kept (optional)
  RESTORE_CPUS, RESTORE_MEMORY   limits for the container (default 1, 1g)
  HEARTBEAT_URL     requested on success, and with /fail appended on failure
TEXT
}

if [ $# -ne 1 ] || [ "$1" = "--help" ]; then
  usage
  exit 2
fi

dump="$1"
pg_major="${PG_MAJOR:-18}"
required_tables="${REQUIRED_TABLES:-User Organization Course Class EnrolledUsers}"
freshness_tables="${FRESHNESS_TABLES:-User Class submission session}"
max_age_hours="${MAX_AGE_HOURS:-48}"
max_drop_percent="${MAX_DROP_PERCENT:-20}"
state_file="${STATE_FILE:-}"
name="restore-check-$$-$RANDOM"
problems=()
started_at=$(date +%s)

log() { printf '%s\n' "$*" >&2; }
problem() {
  problems+=("$1")
  log "FAILED: $1"
}

heartbeat() {
  [ -n "${HEARTBEAT_URL:-}" ] || return 0
  curl -fsS --max-time 15 --retry 3 -o /dev/null "$HEARTBEAT_URL$1" || log "could not reach the heartbeat URL"
}

finish() {
  local status=$?
  trap - EXIT
  docker rm -fv "$name" >/dev/null 2>&1 || true
  if [ "$status" -eq 0 ]; then heartbeat ""; else heartbeat "/fail"; fi
  exit "$status"
}
trap finish EXIT
trap 'exit 130' INT TERM

[ -s "$dump" ] || { log "no such dump, or it is empty: $dump"; exit 1; }
dump="$(cd "$(dirname "$dump")" && pwd)/$(basename "$dump")"

docker run -d --name "$name" --network none \
  --cpus "${RESTORE_CPUS:-1}" --memory "${RESTORE_MEMORY:-1g}" \
  -e POSTGRES_HOST_AUTH_METHOD=trust \
  -v "$dump:/dump:ro" \
  "postgres:$pg_major-alpine" \
  -c fsync=off -c full_page_writes=off -c synchronous_commit=off -c max_wal_size=2GB >/dev/null

# The image restarts the server once during setup, so wait on TCP, not the socket.
for attempt in $(seq 1 60); do
  docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres && break
  if [ "$attempt" = 60 ]; then
    log "the throwaway database did not start"
    docker logs --tail 20 "$name" >&2
    exit 1
  fi
  sleep 1
done
docker exec "$name" createdb -U postgres restored

query() { docker exec -i "$name" psql -XqAt -v ON_ERROR_STOP=1 -U postgres -d restored "$@"; }

log "restoring $(du -h "$dump" | cut -f1) into a throwaway Postgres $pg_major"
if ! docker exec -i "$name" sh -s >&2 <<'RESTORE'; then
set -e
magic="$(head -c 5 /dump | od -An -tx1 | tr -d ' \n')"
case "$magic" in
  1f8b*) gunzip -c /dump > /tmp/dump ; file=/tmp/dump ;;
  *) file=/dump ;;
esac
if [ "$(head -c 5 "$file")" = PGDMP ]; then
  pg_restore --exit-on-error --no-owner --no-acl -U postgres -d restored "$file"
else
  psql -Xq -v ON_ERROR_STOP=1 -U postgres -d restored -f "$file" >/dev/null
fi
RESTORE
  problem "the dump does not restore cleanly"
  exit 1
fi

tables="$(query -c "select count(*) from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'")"
[ "$tables" -gt 0 ] || problem "no tables were restored"

exists() { [ "$(query -v t="\"$1\"" <<<"select to_regclass(:'t') is not null")" = t ]; }

broken="$(query -c "select (select count(*) from pg_index where not indisvalid) + (select count(*) from pg_constraint where not convalidated)")"
[ "$broken" = 0 ] || problem "$broken indexes or constraints are not valid"

counts=""
for table in $required_tables; do
  if ! exists "$table"; then
    problem "table $table is missing"
    continue
  fi
  rows="$(query -c "select count(*) from \"$table\"")"
  counts="$counts$table $rows"$'\n'
  if [ "$rows" -eq 0 ]; then
    problem "table $table is empty"
  elif [ -n "$state_file" ] && [ -f "$state_file" ]; then
    before="$(awk -v t="$table" '$1 == t { print $2 }' "$state_file")"
    if [ -n "$before" ] && [ $((rows * 100)) -lt $((before * (100 - max_drop_percent))) ]; then
      problem "table $table went from $before to $rows rows"
    fi
  fi
done

newest=""
for table in $freshness_tables; do
  exists "$table" || continue
  value="$(query -c "select coalesce(extract(epoch from max(\"createdAt\"))::bigint, 0) from \"$table\"")"
  if [ "${value:-0}" -gt "${newest:-0}" ]; then newest="$value"; fi
done
age_hours="unknown"
if [ -n "$newest" ]; then
  # createdAt has no time zone and is stored in UTC.
  age_hours=$((($(date +%s) - newest) / 3600))
fi
if [ "$max_age_hours" -gt 0 ]; then
  if [ "$age_hours" = unknown ]; then
    problem "could not tell how old the data is"
  elif [ "$age_hours" -gt "$max_age_hours" ]; then
    problem "the newest row is $age_hours hours old"
  fi
fi

printf 'tables: %s\n' "$tables"
printf '%s' "$counts" | sed 's/^/rows: /'
printf 'newest row: %s hours old\n' "$age_hours"
printf 'took: %s seconds\n' "$(($(date +%s) - started_at))"

if [ "${#problems[@]}" -gt 0 ]; then
  log "${#problems[@]} problem(s) found"
  exit 1
fi
if [ -n "$state_file" ]; then
  printf '%s' "$counts" >"$state_file.tmp" && mv "$state_file.tmp" "$state_file"
fi
echo "backup verified"
