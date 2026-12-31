-- 0011: gallery, new arrivals, outfit-to-bay, atomic variant saving, safe deletion
alter table public.products add column is_new_arrival boolean not null default false;
create table public.product_media (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  media_id uuid not null references public.media_assets(id) on delete restrict,
  sort_order int not null default 0,
  unique (product_id, media_id)
);
alter table public.product_media enable row level security;
revoke all on public.product_media from anon, authenticated;
grant select, insert, update, delete on public.product_media to authenticated;
create policy admin_all on public.product_media for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
alter table public.outfit_products add column id uuid not null default gen_random_uuid() unique;
alter table public.product_color_media add column id uuid not null default gen_random_uuid() unique;
alter table public.outfits add column bay_id uuid references public.bays(id) on delete set null;

create function public.check_outfit_bay() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.bay_id is not null and not exists (select 1 from public.bays b join public.outfit_collections c
       on c.environment_id = b.environment_id where b.id = new.bay_id and c.id = new.collection_id) then
    raise exception 'bay belongs to a different showroom' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger same_env before insert or update on public.outfits for each row execute function public.check_outfit_bay();

-- a variant with stock promised to open orders cannot be deleted (also blocks deleting its product)
create function public.block_reserved_delete() returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.inventory where variant_id = old.id and reserved > 0) then
    raise exception 'open orders still reserve this item' using errcode = '23503';
  end if;
  return old;
end $$;
create trigger no_reserved_delete before delete on public.product_variants
  for each row execute function public.block_reserved_delete();

create function public.save_variant(p_id uuid, p_product uuid, p_sku text, p_values uuid[],
  p_regular bigint, p_sale bigint, p_active boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := p_id;
begin
  if not public.is_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  if coalesce(trim(p_sku), '') = '' or p_regular is null or p_sale >= p_regular then
    raise exception 'SKU and price are required; the sale price must be lower' using errcode = '23514';
  end if;
  if v is null then
    insert into public.product_variants (product_id, sku, is_active) values (p_product, trim(p_sku), p_active) returning id into v;
  else
    update public.product_variants set sku = trim(p_sku), is_active = p_active where id = v and product_id = p_product;
    if not found then raise exception 'variant not found'; end if;
  end if;
  delete from public.variant_option_values where variant_id = v;
  insert into public.variant_option_values select v, option_type_id, id from public.option_values where id = any(p_values);
  insert into public.variant_prices values (v, coalesce(p_sale, p_regular), case when p_sale is not null then p_regular end)
    on conflict (variant_id) do update set price_minor = excluded.price_minor, compare_at_minor = excluded.compare_at_minor;
  return v;
end $$;

alter function public.build_snapshot() rename to build_i18n_snapshot;
create function public.build_snapshot() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare doc jsonb := public.build_i18n_snapshot(); g jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(x) order by x.sort_order), '[]') into g
    from public.product_media x join public.products p on p.id = x.product_id and p.is_enabled;
  return jsonb_set(doc || jsonb_build_object('productMedia', g), '{media}', (doc->'media') || coalesce((
    select jsonb_object_agg(m.id, jsonb_build_object('bucket', m.bucket, 'path', m.path, 'kind', m.kind,
      'mime', m.mime_type, 'width', m.width, 'height', m.height, 'alt', m.alt_text))
    from public.media_assets m where strpos(g::text, m.id::text) > 0), '{}'));
end $$;
revoke execute on function public.build_i18n_snapshot(), public.build_snapshot(), public.check_outfit_bay(),
  public.block_reserved_delete(), public.save_variant(uuid,uuid,text,uuid[],bigint,bigint,boolean) from public, anon, authenticated;
grant execute on function public.build_snapshot(), public.save_variant(uuid,uuid,text,uuid[],bigint,bigint,boolean) to authenticated;
insert into public.option_types (name, kind, sort_order) values ('Size','text',0), ('Color','color',1) on conflict (name) do nothing;
