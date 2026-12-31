cd "$(dirname "$0")/.."   # needs PostgreSQL 16, GoTrue in /tmp/auth, PostgREST at /tmp/postgrest, browser packages in /tmp/br
export PATH=/usr/lib/postgresql/16/bin:$PATH
fuser -k 3200/tcp 3999/tcp 4000/tcp 9999/tcp 2525/tcp >/dev/null 2>&1; su postgres -c "$(which pg_ctl) -D /tmp/e2c/data -m immediate stop" >/dev/null 2>&1; sleep 1
rm -rf /tmp/e2c; mkdir /tmp/e2c; cp -r supabase /tmp/e2c/sql; cp -r /tmp/auth/migrations /tmp/e2c/authmig; chown -R postgres /tmp/e2c
B=/usr/lib/postgresql/16/bin; P="psql -h /tmp/e2c -p 5800 -U postgres -d postgres -qAt -v ON_ERROR_STOP=1"
su postgres -c "$B/initdb -E UTF8 --locale=C.UTF-8 -D /tmp/e2c/data >/dev/null && $B/pg_ctl -D /tmp/e2c/data -o '-k /tmp/e2c -p 5800' -l /tmp/e2c/log start >/dev/null" </dev/null
$P -c "create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; create role api login noinherit; grant anon,authenticated,service_role to api;
 create role supabase_auth_admin login superuser; create schema auth authorization supabase_auth_admin; alter role supabase_auth_admin set search_path = auth; create role postgres_ login;
 create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
 create table storage.objects (id serial, bucket_id text, name text); alter table storage.objects enable row level security;
 grant usage on schema public, auth, storage to anon, authenticated, service_role;"
export GOTRUE_DB_DRIVER=postgres DATABASE_URL="postgres://supabase_auth_admin@localhost/postgres?host=/tmp/e2c&port=5800&sslmode=disable" GOTRUE_DB_NAMESPACE=auth GOTRUE_DB_MIGRATIONS_PATH=/tmp/e2c/authmig \
 GOTRUE_JWT_SECRET=0123456789012345678901234567890123456789 GOTRUE_JWT_AUD=authenticated GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_JWT_ADMIN_ROLES=service_role GOTRUE_JWT_EXP=3600 \
 API_EXTERNAL_URL=http://127.0.0.1:4000/auth/v1 GOTRUE_SITE_URL=http://localhost:3200 GOTRUE_API_HOST=127.0.0.1 PORT=9999 GOTRUE_EXTERNAL_EMAIL_ENABLED=true GOTRUE_MAILER_AUTOCONFIRM=false \
 GOTRUE_SMTP_HOST=127.0.0.1 GOTRUE_SMTP_PORT=2525 GOTRUE_SMTP_ADMIN_EMAIL=shop@velmora.test GOTRUE_SMTP_MAX_FREQUENCY=1s GOTRUE_RATE_LIMIT_EMAIL_SENT=1000 GOTRUE_MAILER_OTP_EXP=25 GOTRUE_PASSWORD_MIN_LENGTH=10 \
 GOTRUE_MAILER_TEMPLATES_CONFIRMATION=http://127.0.0.1:4000/templates/confirmation.html GOTRUE_MAILER_TEMPLATES_RECOVERY=http://127.0.0.1:4000/templates/recovery.html GOTRUE_MAILER_TEMPLATES_EMAIL_CHANGE=http://127.0.0.1:4000/templates/email_change.html
timeout 60 /tmp/auth/auth migrate >/tmp/e2c/migrate.log 2>&1 || tail -5 /tmp/e2c/migrate.log
$P -c "create or replace function auth.uid() returns uuid language sql stable as \$\$ select (nullif(current_setting('request.jwt.claims',true),'')::json->>'sub')::uuid \$\$;
 grant execute on function auth.uid() to anon, authenticated, service_role;"
for f in /tmp/e2c/sql/migrations/*.sql /tmp/e2c/sql/seed.sql; do $P -f $f >/dev/null 2>&1 || { echo FAILED $f; $P -f $f 2>&1 | head -3; }; done
(timeout 250 /tmp/auth/auth serve >/tmp/e2c/auth.log 2>&1 </dev/null &)
(PGRST_DB_URI="postgres://api@/postgres?host=/tmp/e2c&port=5800" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET=$GOTRUE_JWT_SECRET PGRST_SERVER_PORT=3999 timeout 250 /tmp/postgrest >/tmp/e2c/rest.log 2>&1 </dev/null &)
export NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:4000 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$(python3 tests/e2e_commerce.py key) SUPABASE_SECRET_KEY=$(python3 tests/e2e_commerce.py secret) NEXT_PUBLIC_SITE_URL=http://localhost:3200 CRON_SECRET=test-cron BROWSER_DIR=/tmp/br PGDIR=/tmp/e2c
rm -rf .next; timeout 120 npm run build >/tmp/b.log 2>&1 || tail -20 /tmp/b.log
(timeout 230 npx next start -p 3200 >/tmp/n.log 2>&1 </dev/null &)
sleep 4; timeout 200 python3 tests/e2e_commerce.py 2>&1 | tail -70
grep -iE '⨯|error' /tmp/n.log | head -5
fuser -k 3200/tcp 3999/tcp 9999/tcp >/dev/null 2>&1; su postgres -c "$B/pg_ctl -D /tmp/e2c/data -m immediate stop" >/dev/null 2>&1
