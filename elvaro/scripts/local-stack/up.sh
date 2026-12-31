#!/usr/bin/env bash
# Fresh local database with demo content. Usage: STACK_BIN=... scripts/local-stack/up.sh
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
"$HERE/start.sh" >/dev/null
psql -h 127.0.0.1 -p 54329 -U postgres -v ON_ERROR_STOP=1 -qf "$HERE/../../supabase/seed.sql"
echo "stack ready"
