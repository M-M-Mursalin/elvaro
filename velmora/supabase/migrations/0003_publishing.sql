-- 0003: draft → publish. Visitors only ever read an immutable release.
create table public.releases (
  id bigint generated always as identity primary key,
  note text,
  snapshot jsonb not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.publish_state (
  id boolean primary key default true check (id),
  current_release_id bigint references public.releases(id) on delete restrict,
  published_at timestamptz
);
insert into public.publish_state (id) values (true);

-- files a release depends on; they cannot be deleted while that release exists
create table public.release_media (
  release_id bigint not null references public.releases(id) on delete cascade,
  media_id uuid not null references public.media_assets(id) on delete restrict,
  primary key (release_id, media_id)
);

-- Builds the whole site document from draft tables. Disabled rows are left out.
create function public.build_snapshot() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare doc jsonb;
begin
  if not public.is_admin() then raise exception 'not authorised' using errcode = '42501'; end if;

  with
  env as (select * from public.environments where is_enabled),
  bay as (select b.* from public.bays b join env on env.id = b.environment_id where b.is_enabled),
  plc as (select p.* from public.placements p join bay on bay.id = p.bay_id
          join public.products pr on pr.id = p.product_id and pr.is_enabled),
  col as (select c.* from public.outfit_collections c join env on env.id = c.environment_id where c.is_enabled),
  fit as (select o.* from public.outfits o join col on col.id = o.collection_id where o.is_enabled),
  pg  as (select * from public.pages where is_enabled),
  sec as (select s.* from public.page_sections s join pg on pg.id = s.page_id where s.is_enabled)
  select jsonb_build_object(
    'schemaVersion', 1,
    'settings', (select to_jsonb(x) from public.site_settings x),
    'theme',    (select to_jsonb(x) from public.theme x),
    'social',   coalesce((select jsonb_agg(to_jsonb(x) order by x.sort_order) from public.social_links x where x.is_enabled), '[]'),
    'environments', coalesce((select jsonb_agg(to_jsonb(env) order by env.sort_order) from env), '[]'),
    'lights',   coalesce((select jsonb_agg(to_jsonb(l)) from public.lights l join env on env.id = l.environment_id where l.is_enabled), '[]'),
    'cameraStops', coalesce((select jsonb_agg(to_jsonb(c) order by c.sort_order) from public.camera_stops c join env on env.id = c.environment_id), '[]'),
    'cameraTransitions', coalesce((select jsonb_agg(to_jsonb(t)) from public.camera_transitions t join env on env.id = t.environment_id), '[]'),
    'bays',     coalesce((select jsonb_agg(to_jsonb(bay) order by bay.sort_order) from bay), '[]'),
    'portals',  coalesce((select jsonb_agg(to_jsonb(p)) from public.portals p
                  where p.is_enabled and p.environment_id in (select id from env)
                    and p.target_environment_id in (select id from env)), '[]'),
    'categories', coalesce((select jsonb_agg(to_jsonb(c) order by c.sort_order) from public.categories c), '[]'),
    'products', coalesce((select jsonb_agg(to_jsonb(p) order by p.sort_order) from public.products p where p.is_enabled), '[]'),
    'placements', coalesce((select jsonb_agg(to_jsonb(plc) order by plc.sort_order) from plc), '[]'),
    'outfitCollections', coalesce((select jsonb_agg(to_jsonb(col) order by col.sort_order) from col), '[]'),
    'outfits',  coalesce((select jsonb_agg(to_jsonb(fit) order by fit.sort_order) from fit), '[]'),
    'outfitProducts', coalesce((select jsonb_agg(to_jsonb(op) order by op.sort_order) from public.outfit_products op
                  join fit on fit.id = op.outfit_id join public.products p on p.id = op.product_id and p.is_enabled), '[]'),
    'tourSteps', coalesce((select jsonb_agg(to_jsonb(t) order by t.sort_order) from public.tour_steps t
                  where t.environment_id in (select id from env)
                    and (t.placement_id is null or t.placement_id in (select id from plc))
                    and (t.outfit_id is null or t.outfit_id in (select id from fit))), '[]'),
    'animations', coalesce((select jsonb_object_agg(a.key, to_jsonb(a)) from public.animation_settings a), '{}'),
    'pages',    coalesce((select jsonb_agg(to_jsonb(pg)) from pg), '[]'),
    'sections', coalesce((select jsonb_agg(to_jsonb(sec) order by sec.sort_order) from sec), '[]'),
    'navigation', coalesce((select jsonb_agg(to_jsonb(n) order by n.sort_order) from public.navigation_items n
                  where n.is_enabled and (n.page_id is null or n.page_id in (select id from pg))
                    and (n.environment_id is null or n.environment_id in (select id from env))), '[]'),
    'seo',      coalesce((select jsonb_agg(to_jsonb(s)) from public.seo s
                  where (s.page_id is null or s.page_id in (select id from pg))
                    and (s.environment_id is null or s.environment_id in (select id from env))), '[]')
  ) into doc;

  -- attach only the media that the document actually mentions
  return doc || jsonb_build_object('media', coalesce((
    select jsonb_object_agg(m.id, jsonb_build_object('bucket', m.bucket, 'path', m.path, 'kind', m.kind,
             'mime', m.mime_type, 'width', m.width, 'height', m.height, 'alt', m.alt_text))
    from public.media_assets m
    where m.bucket = 'media' and strpos(doc::text, m.id::text) > 0), '{}'));
end $$;

create function public.publish_site(p_note text default null) returns bigint
language plpgsql security definer set search_path = '' as $$
declare doc jsonb; rid bigint;
begin
  if not public.is_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('publish_site'));   -- one publish at a time
  doc := public.build_snapshot();
  if jsonb_array_length(doc->'environments') = 0 then
    raise exception 'publish needs at least one enabled environment';
  end if;
  insert into public.releases (note, snapshot, created_by) values (p_note, doc, auth.uid()) returning id into rid;
  insert into public.release_media select rid, k::uuid from jsonb_object_keys(doc->'media') k;
  update public.publish_state set current_release_id = rid, published_at = now() where id;
  return rid;
end $$;

create function public.rollback_to(p_release bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  if not exists (select 1 from public.releases where id = p_release) then raise exception 'unknown release'; end if;
  update public.publish_state set current_release_id = p_release, published_at = now() where id;
end $$;

-- the only thing visitors can call
create function public.get_published_site() returns jsonb
language sql stable security definer set search_path = '' as $$
  select r.snapshot from public.publish_state s
  join public.releases r on r.id = s.current_release_id;
$$;

-- drag-and-drop ordering, atomic, whitelisted tables
create function public.reorder(p_table text, p_ids uuid[]) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  if p_table not in ('environments','camera_stops','bays','categories','products','placements',
                     'outfit_collections','outfits','page_sections','navigation_items','social_links','tour_steps') then
    raise exception 'table cannot be reordered';
  end if;
  execute format('update public.%I t set sort_order = v.pos from unnest($1) with ordinality v(id, pos) where t.id = v.id', p_table)
  using p_ids;
end $$;

-- old releases keep their files alive; owners can trim history
create function public.prune_releases(p_keep int default 20) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.is_owner() then raise exception 'not authorised' using errcode = '42501'; end if;
  delete from public.releases where id not in
    (select id from public.releases order by id desc limit greatest(p_keep, 1))
    and id is distinct from (select current_release_id from public.publish_state);
  get diagnostics n = row_count;
  return n;
end $$;
