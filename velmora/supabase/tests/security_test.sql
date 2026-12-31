\set ON_ERROR_STOP on
insert into auth.users (id,email) values ('00000000-0000-0000-0000-000000000001','owner@test'),
                              ('00000000-0000-0000-0000-000000000002','stranger@test');
insert into public.admin_profiles (user_id, role) values ('00000000-0000-0000-0000-000000000001','owner');

create schema t;
create function t.must_fail(sql text, label text) returns text language plpgsql as $$
begin
  begin execute sql; exception when others then return 'PASS ' || label || ' (' || sqlerrm || ')'; end;
  raise exception 'FAIL: %', label;
end $$;
create function t.check_true(ok boolean, label text) returns text language plpgsql as $$
begin if ok is not true then raise exception 'FAIL: %', label; end if; return 'PASS ' || label; end $$;
grant usage on schema t to anon, authenticated;

set role anon;
select t.must_fail('select * from public.products', 'visitor cannot read draft products');
select t.must_fail('select public.publish_site()', 'visitor cannot publish');
select t.check_true(public.get_published_site() is null, 'nothing is public before first publish');
reset role;

set role authenticated; set test.uid = '00000000-0000-0000-0000-000000000002';
select t.check_true((select count(*) from public.theme) = 0, 'signed-in non-admin sees no rows');
select t.must_fail('insert into public.categories(name,slug) values (''x'',''x'')', 'non-admin cannot write');
select t.must_fail('select public.publish_site()', 'non-admin cannot publish');

set test.uid = '00000000-0000-0000-0000-000000000001';
insert into public.media_assets (id,kind,path,file_name,mime_type,size_bytes)
 values ('10000000-0000-0000-0000-000000000001','image','a/front.webp','front.webp','image/webp',100);
insert into public.products (name,slug,front_media_id,is_enabled) values
 ('Washed Tee','washed-tee','10000000-0000-0000-0000-000000000001',true);
insert into public.products (name,slug) values ('Hidden draft','hidden-draft');
select t.must_fail('update public.products set is_enabled = true where slug = ''hidden-draft''', 'product without photo cannot go live');
select t.must_fail('insert into public.social_links(platform,url) values (''x'',''javascript:alert(1)'')', 'javascript: links rejected');
select t.check_true(public.publish_site('first') > 0, 'owner can publish');
select t.check_true(jsonb_array_length(public.get_published_site()->'products') = 1, 'disabled product excluded');
select t.check_true(public.get_published_site()->'media' ? '10000000-0000-0000-0000-000000000001', 'used media included');
update public.products set name = 'Renamed' where slug = 'washed-tee';
select t.check_true(public.get_published_site()->'products'->0->>'name' = 'Washed Tee', 'draft edit not public');
select public.publish_site('second');
select t.check_true(public.get_published_site()->'products'->0->>'name' = 'Renamed', 'publish makes edit public');
select public.rollback_to((select min(id) from public.releases));
select t.check_true(public.get_published_site()->'products'->0->>'name' = 'Washed Tee', 'rollback works');
delete from public.products where slug = 'washed-tee';
select t.must_fail('delete from public.media_assets', 'media used by a release cannot be deleted');
select t.must_fail('delete from public.admin_profiles', 'last owner cannot be removed');
select t.must_fail('update public.releases set snapshot = ''{}''', 'releases are immutable via API');
reset role;

set role authenticated; set test.uid = '00000000-0000-0000-0000-000000000001';
select t.check_true(public.prune_releases(1) = 0, 'prune keeps newest and live release');
select public.publish_site('third');
select t.check_true(public.prune_releases(1) = 2, 'owner can prune old releases');
insert into public.environments (id,name,slug) values ('20000000-0000-0000-0000-000000000001','Second','second');
insert into public.bays (id,environment_id,name) values ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','B');
select t.must_fail($q$insert into public.tour_steps(environment_id,action,camera_stop_id)
  select '20000000-0000-0000-0000-000000000001','move',id from public.camera_stops limit 1$q$, 'cross-showroom reference rejected');
reset role;
