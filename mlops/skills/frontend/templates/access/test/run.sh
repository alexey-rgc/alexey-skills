#!/usr/bin/env bash
# Applies access_roles.sql and example_policies.sql to a throwaway Postgres and runs checks.sql,
# twice: once with Supabase's older defaults (every new public table and function open to the
# API roles) and once with the newer ones (nothing granted by default).
# Needs Homebrew's postgresql@17. The server listens on a socket in a temporary folder only,
# never on a network port. Leaves nothing running and nothing on disk.
set -euo pipefail
# Postgres refuses to start under an unset or invalid locale.
export LC_ALL=en_US.UTF-8
BIN="${PG_BIN:-/opt/homebrew/opt/postgresql@17/bin}"
HERE="$(cd "$(dirname "$0")" && pwd)"
PORT=55433

run_checks() {
    local loose="$1" label="$2" data out
    # A short path: a socket's full path may not exceed about 100 characters.
    data="$(mktemp -d /tmp/pgaccess.XXXXXX)"
    trap '"$BIN/pg_ctl" -D "'"$data"'" stop -m fast >/dev/null 2>&1 || true; rm -rf "'"$data"'"' EXIT
    "$BIN/initdb" -D "$data" -A trust -U postgres --locale=C -E UTF8 >/dev/null
    "$BIN/pg_ctl" -D "$data" -o "-p $PORT -k $data -c listen_addresses=''" -l "$data/log" -w start >/dev/null \
        || { cat "$data/log"; exit 1; }
    local psql=("$BIN/psql" -h "$data" -p "$PORT" -U postgres -d postgres -X -q -v ON_ERROR_STOP=1)
    "${psql[@]}" -v loose="$loose" -f "$HERE/supabase_stub.sql"
    "${psql[@]}" -f "$HERE/../access_roles.sql"
    "${psql[@]}" -f "$HERE/../example_policies.sql"
    out="$("${psql[@]}" -t -A -f "$HERE/checks.sql" 2>&1)" || { echo "$out" | grep -E "FAIL|ERROR"; exit 1; }
    out="$(echo "$out" | sed -e 's/^psql:[^ ]* NOTICE:  //')"
    if echo "$out" | grep -qE "FAIL|ERROR"; then echo "$out" | grep -E "FAIL|ERROR"; exit 1; fi
    [ "${VERBOSE:-0}" = "1" ] && echo "$out" | grep -E "^ok"
    echo "$label: all $(echo "$out" | grep -cE '^ok') checks passed"
    "$BIN/pg_ctl" -D "$data" stop -m fast >/dev/null
    rm -rf "$data"
    trap - EXIT
}

run_checks on  "older defaults (open)"
run_checks off "newer defaults (closed)"
