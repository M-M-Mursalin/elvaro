#!/usr/bin/env bash
# Full logical backup before a migration. Usage: DB_URL='postgresql://...' ./tools/backup.sh [dir]
# The file contains customer data: store it encrypted and never commit it or put it in a ZIP.
set -euo pipefail
: "${DB_URL:?set DB_URL to the database connection string}"
out="${1:-backups}/velmora-$(date +%Y%m%d-%H%M%S).dump"
mkdir -p "$(dirname "$out")"; umask 077
pg_dump "$DB_URL" --format=custom --no-owner --schema=public --schema=auth --file="$out"
pg_restore --list "$out" >/dev/null && echo "Backup written and readable: $out"
