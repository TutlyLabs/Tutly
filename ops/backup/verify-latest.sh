#!/usr/bin/env bash
# Downloads the newest dump from S3-compatible storage and verifies it.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
: "${BACKUP_S3_ENDPOINT:?}" "${BACKUP_S3_BUCKET:?}" "${BACKUP_S3_ACCESS_KEY:?}" "${BACKUP_S3_SECRET_KEY:?}"
region="${BACKUP_S3_REGION:-auto}"
prefix="${BACKUP_S3_PREFIX:-}"

work="$(mktemp -d "${TMPDIR:-/tmp}/backup-verify.XXXXXX")"
trap 'rm -rf "$work"' EXIT
chmod 700 "$work"

failed() {
  echo "$1" >&2
  if [ -n "${HEARTBEAT_URL:-}" ]; then
    curl -fsS --max-time 15 --retry 3 -o /dev/null "$HEARTBEAT_URL/fail" || true
  fi
  exit 1
}

# Credentials go through stdin, so they never show up in the process list.
s3() {
  curl -fsS --retry 3 --config - "$@" <<CONFIG
user = "$BACKUP_S3_ACCESS_KEY:$BACKUP_S3_SECRET_KEY"
aws-sigv4 = "aws:amz:$region:s3"
CONFIG
}

# Encodes only what must be: signatures cover the exact form S3 expects.
encode() {
  local LC_ALL=C text="$1" i char
  for ((i = 0; i < ${#text}; i++)); do
    char="${text:i:1}"
    case "$char" in
      [A-Za-z0-9._~-]) printf '%s' "$char" ;;
      *) printf '%%%02X' "'$char" ;;
    esac
  done
}

bucket_url="${BACKUP_S3_ENDPOINT%/}/$BACKUP_S3_BUCKET"
s3 -o "$work/list.xml" "$bucket_url?list-type=2&prefix=$(encode "$prefix")" ||
  failed "could not list the backups"

newest="$(
  tr -d '\n' <"$work/list.xml" | sed 's/<Contents>/\n&/g' |
    sed -n 's/^<Contents>.*<Key>\([^<]*\)<\/Key>.*<LastModified>\([^<]*\)<\/LastModified>.*/\2 \1/p' |
    sort | tail -n 1
)"
[ -n "$newest" ] || failed "no backups found"
key="${newest#* }"
echo "newest backup is from ${newest%% *}"

# Keep the slashes, encode the rest.
path="$(printf '%s' "$key" | tr '/' '\n' | while IFS= read -r part || [ -n "$part" ]; do printf '/%s' "$(encode "$part")"; done)"
s3 -o "$work/dump" "$bucket_url$path" || failed "could not download the newest backup"

"$here/verify-restore.sh" "$work/dump"
