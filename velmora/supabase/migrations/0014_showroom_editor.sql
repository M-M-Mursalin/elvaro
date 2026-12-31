-- 0014: material settings, texture uploads and an atomic save for the visual editor
alter table public.environments
  add column look jsonb not null default '{}' check (jsonb_typeof(look) = 'object'),
  add column wood_media_id uuid references public.media_assets(id) on delete restrict,
  add column floor_media_id uuid references public.media_assets(id) on delete restrict,
  add column wall_media_id uuid references public.media_assets(id) on delete restrict;

create function public.upsert_row(p_table text, p_row jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare cols text; sets text;
begin
  select string_agg(quote_ident(column_name), ','), string_agg(format('%1$I = excluded.%1$I', column_name), ',')
    into cols, sets from information_schema.columns
    where table_schema = 'public' and table_name = p_table and p_row ? column_name and column_name <> 'updated_at';
  execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1)
                  on conflict (id) do update set %s', p_table, cols, cols, p_table, sets) using p_row;
end $$;

-- everything the editor changes, in one transaction; p_version stops two editors overwriting each other
create function public.save_showroom(p_env uuid, p_version timestamptz, p jsonb) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare r jsonb; t text; e jsonb := p->'environment'; v timestamptz;
begin
  if not public.is_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  select updated_at into v from public.environments where id = p_env for update;
  if v is distinct from p_version then raise exception 'changed elsewhere' using errcode = '40001'; end if;

  -- ids that belong to another showroom may never be taken over
  if exists (select 1 from public.bays where environment_id <> p_env and id::text in (select x->>'id' from jsonb_array_elements(p->'bays') x))
  or exists (select 1 from public.camera_stops where environment_id <> p_env and id::text in (select x->>'id' from jsonb_array_elements(p->'cameraStops') x))
  or exists (select 1 from public.lights where environment_id <> p_env and id::text in (select x->>'id' from jsonb_array_elements(p->'lights') x))
  or exists (select 1 from public.camera_transitions where environment_id <> p_env and id::text in (select x->>'id' from jsonb_array_elements(p->'cameraTransitions') x))
  or exists (select 1 from public.tour_steps where environment_id <> p_env and id::text in (select x->>'id' from jsonb_array_elements(p->'tourSteps') x))
  or exists (select 1 from public.placements pl join public.bays b on b.id = pl.bay_id
             where b.environment_id <> p_env and pl.id::text in (select x->>'id' from jsonb_array_elements(p->'placements') x))
  or exists (select 1 from jsonb_array_elements(p->'placements') x
             where x->>'bay_id' not in (select y->>'id' from jsonb_array_elements(p->'bays') y)) then
    raise exception 'row belongs to a different showroom' using errcode = '23514';
  end if;

  delete from public.tour_steps where environment_id = p_env and id::text not in (select x->>'id' from jsonb_array_elements(p->'tourSteps') x);
  delete from public.camera_transitions where environment_id = p_env and id::text not in (select x->>'id' from jsonb_array_elements(p->'cameraTransitions') x);
  delete from public.placements where bay_id in (select id from public.bays where environment_id = p_env)
    and id::text not in (select x->>'id' from jsonb_array_elements(p->'placements') x);
  delete from public.bays where environment_id = p_env and id::text not in (select x->>'id' from jsonb_array_elements(p->'bays') x);
  delete from public.camera_stops where environment_id = p_env and id::text not in (select x->>'id' from jsonb_array_elements(p->'cameraStops') x);
  delete from public.lights where environment_id = p_env and id::text not in (select x->>'id' from jsonb_array_elements(p->'lights') x);

  for r in select * from jsonb_array_elements(p->'cameraStops') loop perform public.upsert_row('camera_stops', r || jsonb_build_object('environment_id', p_env)); end loop;
  for r in select * from jsonb_array_elements(p->'bays') loop perform public.upsert_row('bays', r || jsonb_build_object('environment_id', p_env)); end loop;
  for r in select * from jsonb_array_elements(p->'placements') loop perform public.upsert_row('placements', r); end loop;
  for r in select * from jsonb_array_elements(p->'cameraTransitions') loop perform public.upsert_row('camera_transitions', r || jsonb_build_object('environment_id', p_env)); end loop;
  for r in select * from jsonb_array_elements(p->'tourSteps') loop perform public.upsert_row('tour_steps', r || jsonb_build_object('environment_id', p_env)); end loop;
  for r in select * from jsonb_array_elements(p->'lights') loop perform public.upsert_row('lights', r || jsonb_build_object('environment_id', p_env)); end loop;

  update public.environments set
    wall_color = e->>'wall_color', floor_color = e->>'floor_color', wood_color = e->>'wood_color', curtain_color = e->>'curtain_color',
    exposure = (e->>'exposure')::numeric, room_width = (e->>'room_width')::numeric, room_depth = (e->>'room_depth')::numeric,
    room_height = (e->>'room_height')::numeric, look = coalesce(e->'look', '{}'), wood_media_id = (e->>'wood_media_id')::uuid,
    floor_media_id = (e->>'floor_media_id')::uuid, wall_media_id = (e->>'wall_media_id')::uuid
    where id = p_env returning updated_at into v;
  update public.animation_settings set is_enabled = (p->'intro'->>'is_enabled')::boolean, duration_ms = (p->'intro'->>'duration_ms')::int,
    delay_ms = (p->'intro'->>'delay_ms')::int, params = coalesce(p->'intro'->'params', '{}') where key = 'intro_unzip';
  return v;
end $$;
revoke execute on function public.upsert_row(text, jsonb), public.save_showroom(uuid, timestamptz, jsonb) from public, anon, authenticated;
grant execute on function public.save_showroom(uuid, timestamptz, jsonb) to authenticated;
