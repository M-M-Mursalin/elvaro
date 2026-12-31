#!/usr/bin/env bash
# Local Supabase-compatible stack for testing without Docker:
# PostgreSQL + Supabase Auth (GoTrue) + PostgREST + a small gateway (storage + mail catcher).
# STACK_BIN must contain: auth/auth, auth/migrations, pgrst/postgrest (GitHub release binaries).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HERE/../.."
STACK_BIN="${STACK_BIN:?set STACK_BIN}"; DATA="${STACK_DATA:-/tmp/elvaro-stack}"
PG="${PG_BIN:-/usr/lib/postgresql/16/bin}"; PORT=54329
asp() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
"$HERE/stop.sh" >/dev/null 2>&1 || true
rm -rf "$DATA"; mkdir -p "$DATA/pg" "$DATA/storage" "$DATA/mail" "$DATA/run"
chmod 755 "$DATA"; [ "$(id -u)" = 0 ] && chown postgres "$DATA/pg" "$DATA/run"
asp "$PG/initdb -D $DATA/pg -U postgres --auth=trust >/dev/null"
asp "$PG/pg_ctl -D $DATA/pg -l $DATA/run/pg.log -o '-p $PORT -k $DATA/run -c listen_addresses=127.0.0.1' -w start >/dev/null"
export PSQL="psql -h 127.0.0.1 -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
$PSQL -f "$HERE/bootstrap.sql"
export GOTRUE_DB_DRIVER=postgres DATABASE_URL="postgres://supabase_auth_admin:postgres@127.0.0.1:$PORT/postgres?sslmode=disable"
export GOTRUE_DB_MIGRATIONS_PATH="$STACK_BIN/auth/migrations" GOTRUE_DB_NAMESPACE=auth
export GOTRUE_SITE_URL="${SITE_URL:-http://localhost:3000}" GOTRUE_URI_ALLOW_LIST="http://localhost:3000/**"
export API_EXTERNAL_URL=http://127.0.0.1:54321/auth/v1
export GOTRUE_JWT_SECRET="local-testing-secret-at-least-32-characters-long" GOTRUE_JWT_AUD=authenticated
export GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_JWT_ADMIN_ROLES=service_role
export GOTRUE_API_HOST=127.0.0.1 PORT_AUTH=9999 GOTRUE_API_PORT=9999
export GOTRUE_EXTERNAL_EMAIL_ENABLED=true GOTRUE_MAILER_AUTOCONFIRM=false
export GOTRUE_SMTP_HOST=127.0.0.1 GOTRUE_SMTP_PORT=2500 GOTRUE_SMTP_ADMIN_EMAIL=noreply@elvaro.test GOTRUE_SMTP_MAX_FREQUENCY=1s
export GOTRUE_RATE_LIMIT_EMAIL_SENT=1000
# Links in mails go through /auth/confirm on the site (same template as production, see docs)
export GOTRUE_MAILER_TEMPLATES_CONFIRMATION=http://127.0.0.1:54321/mail-templates/confirmation
export GOTRUE_MAILER_TEMPLATES_RECOVERY=http://127.0.0.1:54321/mail-templates/recovery
"$STACK_BIN/auth/auth" migrate >"$DATA/run/auth-migrate.log" 2>&1
for f in "$ROOT"/supabase/migrations/*.sql; do $PSQL -f "$f"; done
STACK_DATA="$DATA" nohup node "$HERE/gateway.mjs" >"$DATA/run/gateway.log" 2>&1 &
echo $! >"$DATA/run/gateway.pid"
nohup "$STACK_BIN/auth/auth" serve >"$DATA/run/auth.log" 2>&1 &
echo $! >"$DATA/run/auth.pid"
PGRST_DB_URI="postgres://authenticator:postgres@127.0.0.1:$PORT/postgres" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon \
PGRST_JWT_SECRET="$GOTRUE_JWT_SECRET" PGRST_SERVER_PORT=3001 PGRST_DB_MAX_ROWS=1000 \
  nohup "$STACK_BIN/pgrst/postgrest" >"$DATA/run/pgrst.log" 2>&1 &
echo $! >"$DATA/run/pgrst.pid"
for i in $(seq 1 40); do curl -sf http://127.0.0.1:54321/auth/v1/health >/dev/null && curl -sf http://127.0.0.1:3001/ >/dev/null && break; sleep 0.5; done
node "$HERE/keys.mjs"
