\set ON_ERROR_STOP on
grant usage on schema t to service_role;

set role authenticated; set test.uid = '00000000-0000-0000-0000-000000000001';
insert into public.products (id,name,slug,front_media_id,is_enabled) values
 ('40000000-0000-0000-0000-000000000001','Tee','tee','10000000-0000-0000-0000-000000000001',true);
delete from public.option_types where name='Size';
insert into public.option_types (id,name) values ('41000000-0000-0000-0000-000000000001','Size');
insert into public.option_values (id,option_type_id,label) values ('42000000-0000-0000-0000-000000000001','41000000-0000-0000-0000-000000000001','M');
insert into public.product_variants (id,product_id,sku) values ('43000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','TEE-M');
insert into public.variant_option_values values ('43000000-0000-0000-0000-000000000001','41000000-0000-0000-0000-000000000001','42000000-0000-0000-0000-000000000001');
select t.must_fail($q$with v as (insert into public.product_variants(id,product_id,sku) values ('43000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000001','TEE-M2') returning id) select 1 from v;
  insert into public.variant_option_values values ('43000000-0000-0000-0000-000000000002','41000000-0000-0000-0000-000000000001','42000000-0000-0000-0000-000000000001')$q$, 'duplicate size rejected');
insert into public.variant_prices values ('43000000-0000-0000-0000-000000000001',100000,null);
select public.adjust_stock('43000000-0000-0000-0000-000000000001',5, 'received');
select t.must_fail('update public.inventory set on_hand = 999', 'stock cannot be typed over directly');
insert into public.shipping_methods (id,area,name,price_minor,free_over_minor,is_enabled) values ('45000000-0000-0000-0000-000000000001','inside_dhaka','Test Dhaka',6000,500000,true);
update public.payment_providers set is_enabled = true where code in ('cod','sslcommerz');
insert into public.coupons (code,type,percent_bps,usage_limit) values ('SAVE10','percent',1000,1);
select public.publish_site('catalog');
reset role;

set role anon;
select t.check_true(jsonb_array_length(public.get_live_catalog()) = 1, 'visitor sees live price');
select t.must_fail('select * from public.orders', 'visitor cannot read orders');
select t.must_fail($q$select public.cart_set_item(null,'43000000-0000-0000-0000-000000000001',1)$q$, 'browser cannot call cart functions directly');
reset role;

create temp table k (name text primary key, v text); grant all on k to service_role, authenticated;
set role service_role;
insert into k select 'cart', public.cart_set_item(null,'43000000-0000-0000-0000-000000000001',2)::text;
select t.must_fail($q$select public.cart_set_item((select v::uuid from k where name='cart'),'43000000-0000-0000-0000-000000000001',6)$q$, 'cannot add more than stock');
create function pg_temp.order_(method text, coupon text, expected bigint, key uuid) returns jsonb language sql as $f$
  select public.place_order((select v::uuid from k where name='cart'), method, '45000000-0000-0000-0000-000000000001',
   '{"email":"Buyer@Test.com","phone":"01700000000","fullName":"Buyer"}',
   '{"line1":"Road 1","district":"Dhaka"}', coupon, key, expected) $f$;
select t.must_fail($q$select pg_temp.order_('cod', null, 1, gen_random_uuid())$q$, 'tampered total rejected');
insert into k select 'o1', pg_temp.order_('cod','save10',186000,'50000000-0000-0000-0000-000000000001')->>'orderId';
select t.check_true(pg_temp.order_('cod','save10',186000,'50000000-0000-0000-0000-000000000001')->>'orderId' = (select v from k where name='o1'), 'double submit returns same order');
select public.cart_set_item((select v::uuid from k where name='cart'),'43000000-0000-0000-0000-000000000001',1);
select t.must_fail($q$select pg_temp.order_('cod','SAVE10',96000,gen_random_uuid())$q$, 'coupon usage limit enforced');
reset role;
select t.check_true((select on_hand = 5 and reserved = 2 from public.inventory where variant_id='43000000-0000-0000-0000-000000000001'), 'stock reserved on order');

set role authenticated; set test.uid = '00000000-0000-0000-0000-000000000002';
select t.check_true((select count(*) from public.orders) = 0, 'another user cannot see the order');
select t.must_fail($q$select public.set_order_status((select v::uuid from k where name='o1'),'confirmed')$q$, 'non-staff cannot manage orders');
set test.uid = '00000000-0000-0000-0000-000000000001';
select public.set_order_status((select v::uuid from k where name='o1'),'confirmed');
select public.set_order_status((select v::uuid from k where name='o1'),'shipped');
select public.record_cod_collected((select v::uuid from k where name='o1'));
select t.check_true((select on_hand = 3 and reserved = 0 from public.inventory where variant_id='43000000-0000-0000-0000-000000000001'), 'stock deducted on shipping');
select public.record_refund((select v::uuid from k where name='o1'), 1000, 'r1', 'goodwill');
select t.check_true((select payment_status='partially_refunded' from public.orders where id=(select v::uuid from k where name='o1')), 'refund recorded');
reset role;

set role service_role;
insert into k select 'o2', pg_temp.order_('sslcommerz', null, 106000, gen_random_uuid())->>'orderId';
select t.check_true(public.record_payment('sslcommerz','e1',(select v::uuid from k where name='o2'),'tx1',5,'BDT',true) = 'mismatch', 'wrong amount not accepted');
select t.check_true(public.record_payment('sslcommerz','e2',(select v::uuid from k where name='o2'),'tx2',106000,'BDT',true) = 'paid', 'valid payment confirms order');
select t.check_true(public.record_payment('sslcommerz','e2',(select v::uuid from k where name='o2'),'tx2',106000,'BDT',true) = 'duplicate', 'repeated webhook ignored');
select public.cart_set_item((select v::uuid from k where name='cart'),'43000000-0000-0000-0000-000000000001',1);
insert into k select 'o3', pg_temp.order_('sslcommerz', null, 106000, gen_random_uuid())->>'orderId';
reset role;
update public.orders set expires_at = now() - interval '1 minute' where id = (select v::uuid from k where name='o3');
set role service_role;
select t.check_true(public.expire_unpaid_orders() = 1, 'unpaid order expires');
reset role;
select t.check_true((select reserved = 1 from public.inventory where variant_id='43000000-0000-0000-0000-000000000001'), 'expired stock released');

update auth.users set email = 'buyer@test.com' where id = '00000000-0000-0000-0000-000000000002';
set role authenticated; set test.uid = '00000000-0000-0000-0000-000000000002';
select t.must_fail('select public.claim_customer()', 'unverified email cannot claim orders');
reset role; update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-000000000002';
set role authenticated;
select public.claim_customer();
select t.check_true((select count(*) from public.orders) = 0, 'matching email alone links nothing');
reset role; insert into k select 'n'||row_number() over (order by order_number), order_number::text from public.orders where email='buyer@test.com'; set role authenticated;
select t.check_true(not public.claim_order((select v::bigint from k where name='n1'),'01999999999'), 'wrong mobile number cannot link');
select public.claim_order(v::bigint,'+8801700000000') from k where name in ('n1','n2','n3');
select t.check_true((select count(*) from public.orders) = 3, 'customer sees linked order history');
reset role;

set role service_role;
select t.must_fail($q$select public.quote_cart((select v::uuid from k where name='cart'),'45000000-0000-0000-0000-000000000001','Pabna')$q$, 'inside-Dhaka rate refused outside Dhaka');
reset role;
-- ── languages ──
set role authenticated; set test.uid = '00000000-0000-0000-0000-000000000001';
update public.products set i18n = '{"bn":{"name":"টি-শার্ট"}}' where slug = 'tee';
select t.must_fail($q$update public.products set i18n = '{"bn":{"price":"1"}}'$q$, 'only translatable fields accepted');
select public.publish_site('bn');
reset role; set role anon;
select t.check_true(public.get_published_site()->'products' @> '[{"i18n":{"bn":{"name":"টি-শার্ট"}}}]', 'Bengali name published');
select t.check_true(public.get_ui_strings('bn')->>'cart.title' = 'Cart', 'unapproved Bengali stays hidden');
reset role; update public.ui_strings set bn_approved = true where key = 'cart.title'; set role anon;
select t.check_true(public.get_ui_strings('bn')->>'cart.title' = 'কার্ট', 'approved Bengali shown');
select t.check_true(public.get_default_locale() = 'en', 'English is default');
reset role;
-- ── catalogue (milestone 3) ──
set role authenticated; set test.uid = '00000000-0000-0000-0000-000000000001';
insert into public.products (id,name,slug) values ('60000000-0000-0000-0000-000000000001','Polo','polo');
create function pg_temp.sv(sku text, sale bigint, id uuid default null) returns uuid language sql as
 $$ select public.save_variant(id,'60000000-0000-0000-0000-000000000001',sku,array['42000000-0000-0000-0000-000000000001']::uuid[],150000,sale,true) $$;
insert into k select 'pv', pg_temp.sv('POLO-M', 120000)::text;
select t.check_true((select price_minor=120000 and compare_at_minor=150000 from public.variant_prices where variant_id=(select v::uuid from k where name='pv')), 'sale price stored with regular price');
select pg_temp.sv('POLO-M', null, (select v::uuid from k where name='pv'));
select t.check_true((select price_minor=150000 and compare_at_minor is null from public.variant_prices where variant_id=(select v::uuid from k where name='pv')), 'variant update removes sale');
select t.must_fail($q$select pg_temp.sv('POLO-M2', null)$q$, 'same size twice rejected');
select t.must_fail($q$select pg_temp.sv('POLO-X', 999999)$q$, 'sale above regular rejected');
select public.adjust_stock((select v::uuid from k where name='pv'), 4, 'received');
select t.must_fail($q$select public.adjust_stock((select v::uuid from k where name='pv'), -5, 'x')$q$, 'stock cannot go negative');
insert into public.product_media (product_id,media_id) values ('60000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001');
insert into public.bays (id,environment_id,name) select '61000000-0000-0000-0000-000000000001',id,'Bay A' from public.environments where slug='main';
insert into public.placements (bay_id,product_id) values ('61000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000001');
insert into public.outfit_collections (id,environment_id,name) select '62000000-0000-0000-0000-000000000001',id,'Looks' from public.environments where slug='main';
insert into public.outfits (id,collection_id,name,bay_id) values ('63000000-0000-0000-0000-000000000001','62000000-0000-0000-0000-000000000001','Look 1','61000000-0000-0000-0000-000000000001');
insert into public.outfit_products (outfit_id,product_id) values ('63000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000001');
select t.must_fail($q$insert into public.outfits (collection_id,name,bay_id) values ('62000000-0000-0000-0000-000000000001','Bad','30000000-0000-0000-0000-000000000001')$q$, 'outfit bay must be in its showroom');
select t.must_fail($q$delete from public.media_assets where id='10000000-0000-0000-0000-000000000001'$q$, 'linked image protected');
update public.products set front_media_id='10000000-0000-0000-0000-000000000001', is_enabled=true, is_new_arrival=true where slug='polo';
select t.check_true(public.build_snapshot()->'productMedia' @> '[{"product_id":"60000000-0000-0000-0000-000000000001"}]', 'gallery in snapshot');
delete from public.products where slug='polo';
select t.check_true((select count(*)=0 from public.product_media) and (select count(*)=0 from public.placements where product_id='60000000-0000-0000-0000-000000000001')
  and (select count(*)=0 from public.outfit_products), 'deleting a product removes its links');
select t.must_fail($q$delete from public.products where slug='tee'$q$, 'product with reserved stock cannot be deleted');
reset role;
-- ── publishing (milestone 4) ──
set role authenticated; set test.uid = '00000000-0000-0000-0000-000000000001';
select public.publish_site('base');
select t.check_true(not public.has_unpublished_changes(), 'no changes straight after publish');
insert into public.products (id,name,slug,front_media_id,is_enabled) values ('70000000-0000-0000-0000-000000000001','Draft Shirt','draft-shirt','10000000-0000-0000-0000-000000000001',true);
select public.save_variant(null,'70000000-0000-0000-0000-000000000001','DS-1','{}',50000,null,true);
select t.check_true(public.has_unpublished_changes(), 'draft is detected');
reset role; set role anon;
select t.check_true(not public.get_published_site()::text like '%Draft Shirt%' and not public.get_live_catalog()::text like '%70000000%', 'draft product hidden from visitors');
select t.must_fail('select public.build_snapshot()', 'visitor cannot preview');
select t.must_fail($q$select public.unpublish_site()$q$, 'visitor cannot unpublish');
reset role; set role authenticated; set test.uid = '00000000-0000-0000-0000-000000000002';
select t.must_fail($q$select public.unpublish_item('products','70000000-0000-0000-0000-000000000001')$q$, 'non-admin cannot unpublish');
set test.uid = '00000000-0000-0000-0000-000000000001';
select public.publish_site('with shirt');
select t.check_true(public.get_live_catalog()::text like '%70000000%', 'published product is sellable');
update public.pages set title = 'Unfinished title' where slug = 'home';
select public.unpublish_item('products','70000000-0000-0000-0000-000000000001');
select t.check_true(not public.get_published_site()->'products' @> '[{"slug":"draft-shirt"}]' and not public.get_published_site()::text like '%Unfinished title%', 'unpublish one item leaks no other drafts');
insert into public.page_sections (id,page_id,type,content) select '71000000-0000-0000-0000-000000000001',id,'image','{"image":"10000000-0000-0000-0000-000000000001"}' from public.pages where slug='home';
select t.check_true((select count(*) = 1 from public.section_media), 'section image is tracked');
select t.must_fail($q$update public.page_sections set content='{"button_url":"javascript:alert(1)"}'$q$, 'unsafe section link rejected');
select public.unpublish_site();
select t.check_true(public.get_published_site() is null and public.get_live_catalog() = '[]', 'unpublished site shows and sells nothing');
select public.rollback_to((select max(id) from public.releases where note = 'with shirt'));
select t.check_true(public.get_published_site()->'products' @> '[{"slug":"draft-shirt"}]', 'previous version restored');
reset role;
-- ── showroom (milestone 5) ──
select t.check_true((select count(*) >= 6 from public.bays b join public.environments e on e.id=b.environment_id where e.slug='main'), 'starter bays exist');
set role anon;
select t.must_fail($q$select public.cart_add(null,'43000000-0000-0000-0000-000000000001')$q$, 'browser cannot add to cart directly');
reset role; update public.inventory set on_hand = reserved + 2 where variant_id='43000000-0000-0000-0000-000000000001'; set role service_role;
insert into k select 'c5', public.cart_add(null,'43000000-0000-0000-0000-000000000001','bn')->>'cart';
select t.check_true((public.cart_add((select v::uuid from k where name='c5'),'43000000-0000-0000-0000-000000000001','bn')->>'count')::int = 2, 'adding again increases quantity');
select t.must_fail($q$select public.cart_add((select v::uuid from k where name='c5'),'43000000-0000-0000-0000-000000000001')$q$, 'cannot add beyond stock');
reset role;
-- ── visual editor (milestone 6) ──
create function pg_temp.state() returns jsonb language sql as $f$
  select jsonb_build_object('environment', to_jsonb(e),
    'bays', (select coalesce(jsonb_agg(to_jsonb(x)),'[]') from public.bays x where x.environment_id=e.id),
    'placements', (select coalesce(jsonb_agg(to_jsonb(p)),'[]') from public.placements p join public.bays b on b.id=p.bay_id where b.environment_id=e.id),
    'cameraStops', (select coalesce(jsonb_agg(to_jsonb(x)),'[]') from public.camera_stops x where x.environment_id=e.id),
    'cameraTransitions', '[]'::jsonb, 'tourSteps', '[]'::jsonb, 'lights', '[]'::jsonb,
    'intro', (select to_jsonb(a) from public.animation_settings a where key='intro_unzip'))
  from public.environments e where slug='main' $f$;
set role authenticated; set test.uid = '00000000-0000-0000-0000-000000000001';
insert into k select 'st', pg_temp.state()::text;
insert into k select 'ver', (select v::jsonb->'environment'->>'updated_at' from k where name='st');
select public.save_showroom((select id from public.environments where slug='main'), (select v::timestamptz from k where name='ver'),
  jsonb_set(jsonb_set((select v::jsonb from k where name='st'), '{cameraStops}', (select v::jsonb->'cameraStops' from k where name='st') ||
    '[{"id":"80000000-0000-0000-0000-000000000001","name":"Editor view","pos_x":1,"pos_y":2,"pos_z":3,"target_x":0,"target_y":1,"target_z":0,"fov":40,"is_default":true,"sort_order":9}]'),
    '{environment,look}', '{"reflect":0.4}'));
select t.check_true((select count(*)=1 from public.camera_stops where name='Editor view' and is_default) and (select look->>'reflect'='0.4' from public.environments where slug='main'), 'editor save stores camera and look');
select t.check_true((select count(*) >= 6 from public.bays b join public.environments e on e.id=b.environment_id where e.slug='main'), 'editor save keeps existing bays');
select t.must_fail($q$select public.save_showroom((select id from public.environments where slug='main'), (select v::timestamptz from k where name='ver'), pg_temp.state())$q$, 'stale editor cannot overwrite');
select t.must_fail($q$select public.save_showroom(e.id, e.updated_at, jsonb_set(pg_temp.state(),'{bays}','[{"id":"30000000-0000-0000-0000-000000000001"}]')) from public.environments e where slug='main'$q$, 'cannot take another showroom''s bay');
select public.save_showroom(e.id, e.updated_at, jsonb_set(pg_temp.state(),'{cameraStops}', (select jsonb_agg(x) from jsonb_array_elements(pg_temp.state()->'cameraStops') x where x->>'name' <> 'Editor view'))) from public.environments e where slug='main';
select t.check_true((select count(*)=0 from public.camera_stops where name='Editor view'), 'editor save removes deleted stop');
set test.uid = '00000000-0000-0000-0000-000000000002';
select t.must_fail($q$select public.save_showroom(gen_random_uuid(), now(), '{}')$q$, 'non-admin cannot use the editor save');
reset role;
