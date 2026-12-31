#!/usr/bin/env bash
# Run after commerce_test.sql on a throwaway database. Usage: PGHOST=... PGPORT=... ./concurrency_test.sh
set -e
P="psql -q -At -d postgres -v ON_ERROR_STOP=1"
V=43000000-0000-0000-0000-000000000001
$P -c "update public.inventory set on_hand = reserved + 1 where variant_id = '$V'"
a=$($P -c "select public.cart_set_item(null,'$V',1)"); b=$($P -c "select public.cart_set_item(null,'$V',1)")
buy() { $P -c "begin; select public.place_order('$1','cod','45000000-0000-0000-0000-000000000001',
 '{\"email\":\"$2@test.com\",\"phone\":\"01700000000\",\"fullName\":\"$2\"}','{\"line1\":\"x\",\"district\":\"Dhaka\"}',
 null,gen_random_uuid(),106000); select pg_sleep(1); commit;" >/dev/null 2>&1 && echo ok || echo refused; }
r=$( (buy $a one & buy $b two & wait) | sort | tr '\n' ' ')
[ "$r" = "ok refused " ] && echo "PASS last item sold exactly once" || { echo "FAIL: $r"; exit 1; }
