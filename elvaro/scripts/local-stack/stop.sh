#!/usr/bin/env bash
DATA="${STACK_DATA:-/tmp/elvaro-stack}"; PG="${PG_BIN:-/usr/lib/postgresql/16/bin}"
for p in gateway auth pgrst; do [ -f "$DATA/run/$p.pid" ] && kill "$(cat "$DATA/run/$p.pid")" 2>/dev/null; done
if [ -d "$DATA/pg" ]; then if [ "$(id -u)" = 0 ]; then su postgres -c "$PG/pg_ctl -D $DATA/pg stop -m fast"; else $PG/pg_ctl -D "$DATA/pg" stop -m fast; fi; fi
true
