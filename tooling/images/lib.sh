# shellcheck shell=bash
run_id="smoke-$$"
network="$run_id"
containers=()

cleanup() {
  local status=$?
  if [ "$status" -ne 0 ]; then
    for name in "${containers[@]}"; do
      echo "--- $name"
      docker logs --tail 60 "$name" 2>&1 || true
    done
  fi
  for name in "${containers[@]}"; do docker rm -fv "$name" >/dev/null 2>&1 || true; done
  docker network rm "$network" >/dev/null 2>&1 || true
}
trap cleanup EXIT
docker network create "$network" >/dev/null

# start <name> <docker run arguments...>
start() {
  local name="$run_id-$1"
  shift
  containers+=("$name")
  docker run -d --name "$name" --network "$network" "$@" >/dev/null
}

start_postgres() {
  start db --network-alias db -e POSTGRES_PASSWORD=postgres --tmpfs /var/lib/postgresql/data postgres:17-alpine
  retry 30 docker exec "$run_id-db" pg_isready -q -h 127.0.0.1 -U postgres
}

# Creates every table straight from the Prisma schema.
push_schema() {
  local root version
  root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
  version="$(node -p "require('$root/packages/db/package.json').devDependencies.prisma.replace(/[^0-9.]/g, '')")"
  # Even an offline diff needs a config file that names a datasource.
  docker run --rm -v "$root/packages/db/prisma:/schema:ro" -w /tmp node:22-alpine sh -ec "
    echo 'export default { datasource: { url: \"postgresql://unused/unused\" } }' > prisma.config.mjs
    npx --yes prisma@$version migrate diff --from-empty --to-schema /schema/schema.prisma --script" |
    docker exec -i "$run_id-db" psql -q -v ON_ERROR_STOP=1 -U postgres >/dev/null
  docker exec "$run_id-db" psql -qAt -U postgres -c 'select 1 from "User" limit 0' >/dev/null
}

# address <name> <port>
address() {
  docker port "$run_id-$1" "$2/tcp" | head -n 1
}

retry() {
  local attempts=$1
  shift
  for _ in $(seq 1 "$attempts"); do
    "$@" && return 0
    sleep 1
  done
  echo "gave up waiting for: $*"
  return 1
}

# expect <status> <url>
expect() {
  local got
  got="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 8 "$2" 2>/dev/null)" || true
  [ "$got" = "$1" ]
}

step() { echo "==> $*"; }
