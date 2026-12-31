#!/usr/bin/env bash
# Old data (built by the 6.2 tests) must be identical after 0015, and the backup must restore it.
# Usage as a PostgreSQL superuser: OLD=/path/to/unzipped-6.2/supabase PGHOST=.. PGPORT=.. tests/migration_test.sh
set -euo pipefail
NEW="$(cd "$(dirname "$0")/.." && pwd)/supabase"; : "${OLD:?}"
q() { psql -qAt -v ON_ERROR_STOP=1 -d "$1" "${@:2}"; }
q postgres -c "create database before_db"
( cd "$OLD"; for f in tests/supabase_stub.sql migrations/*.sql seed.sql tests/security_test.sql tests/commerce_test.sql; do q before_db -f "$f" >/dev/null 2>&1; done )
q before_db -c "insert into public.customer_addresses (customer_id,line1,city,district) select id,'House 9','Dhaka','Dhaka' from public.customers where user_id is not null"
q before_db -c "insert into public.customers (email,full_name,phone) values ('lonely@test.com','Guest Without Order','01800000000')"
print() { q "$1" <<'SQL'
select 'order', o.order_number, o.email, o.phone, o.full_name, o.status, o.payment_status, o.total_minor, o.shipping_address, c.email, c.full_name, c.user_id
  from public.orders o join public.customers c on c.id = o.customer_id order by o.order_number;
select 'item', o.order_number, i.sku, i.quantity, i.line_total_minor from public.order_items i join public.orders o on o.id=i.order_id order by 2,3;
select 'event', o.order_number, e.status, e.note from public.order_events e join public.orders o on o.id=e.order_id order by e.id;
select 'customer', email, full_name, phone, user_id, created_at from public.customers order by created_at, email, phone;
select 'address', c.email, a.line1, a.city, a.district from public.customer_addresses a join public.customers c on c.id=a.customer_id order by 2,3;
select 'other', (select count(*) from public.payments), (select count(*) from public.refunds), (select count(*) from public.coupon_redemptions), (select sum(on_hand)||'/'||sum(reserved) from public.inventory);
SQL
}
print before_db > /tmp/before.txt
pg_dump -Fc --no-owner -d before_db -f /tmp/before.dump
q before_db -f "$NEW/migrations/0015_commerce_accounts.sql" >/dev/null
print before_db > /tmp/after.txt
grep -c '^order' /tmp/before.txt | sed 's/^/orders in test data: /'
grep -c '^customer' /tmp/before.txt | sed 's/^/customer records in test data: /'
diff /tmp/before.txt /tmp/after.txt && echo "PASS orders, items, history, customers, addresses, stock identical after migration"
[ "$(q before_db -c "select count(*) from public.customers where user_id is not null and id<>user_id")" = 0 ] && echo "PASS registered customer IDs are Auth UUIDs"
[ "$(q before_db -c "select count(*) from public.customer_id_history")" -ge 1 ] && echo "PASS old IDs kept"
q postgres -c "create database restored_db"; pg_restore --no-owner -d restored_db /tmp/before.dump
print restored_db > /tmp/restored.txt
diff /tmp/before.txt /tmp/restored.txt && echo "PASS backup restores the pre-migration data exactly"
