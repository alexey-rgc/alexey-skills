#!/usr/bin/env bash
# Exercise the packaged storage policies and release operations against a disposable database.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
bin=${PG_BIN:-/opt/homebrew/opt/postgresql@17/bin}
db=$(mktemp -d /tmp/mlops-pg.XXXXXX)
cleanup() {
  "$bin/pg_ctl" -D "$db" stop -m fast >/dev/null 2>&1 || true
  rm -rf "$db"
}
trap cleanup EXIT
"$bin/initdb" -D "$db" -A trust -U postgres --locale=C -E UTF8 >/dev/null
"$bin/pg_ctl" -D "$db" -o "-k $db -p 55574 -c listen_addresses=''" -l "$db/log" -w start >/dev/null
psql=("$bin/psql" -h "$db" -p 55574 -U postgres -d postgres -X -q -v ON_ERROR_STOP=1)
"${psql[@]}" -v loose=on -f "$here/../skills/frontend/templates/access/test/supabase_stub.sql"
"${psql[@]}" -f "$here/../skills/tech-stack/assets/exchange-access.sql"
"${psql[@]}" -f "$here/../skills/tech-stack/assets/model-releases.sql"
"${psql[@]}" -f "$here/model-release-cases.sql"
echo 'Storage isolation, expiry, activation and withdrawal passed.'
