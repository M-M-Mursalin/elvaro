-- 0012: unpublish, change detection, published-only selling, page sections
create function public.is_live_product(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.publish_state s join public.releases r on r.id = s.current_release_id,
    jsonb_array_elements(r.snapshot->'products') p where p->>'id' = p_id::text);
$$;
create or replace function public.get_live_catalog() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'variantId', v.id, 'productId', v.product_id, 'price', p.price_minor, 'compareAt', p.compare_at_minor,
    'available', i.on_hand - i.reserved > 0,
    'lowStock', i.on_hand - i.reserved between 1 and i.low_stock_threshold,
    'options', (select coalesce(jsonb_agg(jsonb_build_object('type', t.name, 'valueId', o.id, 'label', o.label, 'swatch', o.swatch)
                  order by t.sort_order), '[]') from public.variant_option_values x
                join public.option_values o on o.id = x.option_value_id
                join public.option_types t on t.id = x.option_type_id where x.variant_id = v.id)
  ) order by v.sort_order), '[]')
  from public.product_variants v
  join public.products pr on pr.id = v.product_id and pr.is_enabled and public.is_live_product(pr.id)
  join public.variant_prices p on p.variant_id = v.id
  join public.inventory i on i.variant_id = v.id
  where v.is_active;
$$;
create function public.require_live_product() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.product_variants v where v.id = new.variant_id and public.is_live_product(v.product_id)) then
    raise exception 'item unavailable';
  end if;
  return new;
end $$;
create trigger live_only before insert or update on public.cart_items for each row execute function public.require_live_product();
create trigger live_only before insert on public.order_items for each row execute function public.require_live_product();

-- interface text is published with everything else
alter function public.build_snapshot() rename to build_catalog_snapshot;
create function public.build_snapshot() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return public.build_catalog_snapshot() || jsonb_build_object('ui',
    jsonb_build_object('en', public.get_ui_strings('en'), 'bn', public.get_ui_strings('bn')));
end $$;

create function public.has_unpublished_changes() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return public.build_snapshot() is distinct from public.get_published_site();
end $$;

create function public.unpublish_site() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  update public.publish_state set current_release_id = null, published_at = now() where id;
end $$;

-- take one item offline now, without publishing any other draft edits
create function public.unpublish_item(p_kind text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare doc jsonb; rid bigint; r record; k text := p_id::text;
begin
  if not public.is_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('publish_site'));
  if p_kind = 'products' then update public.products set is_enabled = false where id = p_id;
  elsif p_kind = 'outfits' then update public.outfits set is_enabled = false where id = p_id;
  elsif p_kind = 'pages' then update public.pages set is_enabled = false where id = p_id;
  else raise exception 'unknown content type'; end if;
  doc := public.get_published_site();
  if doc is null then return; end if;
  for r in select * from (values
    ('products','products','id'), ('products','placements','product_id'), ('products','outfitProducts','product_id'),
    ('products','productMedia','product_id'), ('products','productColorMedia','product_id'),
    ('outfits','outfits','id'), ('outfits','outfitProducts','outfit_id'), ('outfits','tourSteps','outfit_id'),
    ('pages','pages','id'), ('pages','sections','page_id'), ('pages','navigation','page_id'), ('pages','seo','page_id')) v(kind, list, field)
    where v.kind = p_kind
  loop
    doc := jsonb_set(doc, array[r.list], (select coalesce(jsonb_agg(x), '[]')
      from jsonb_array_elements(doc->r.list) x where x->>r.field is distinct from k));
  end loop;
  insert into public.releases (note, snapshot, created_by) values ('Unpublished one item', doc, auth.uid()) returning id into rid;
  insert into public.release_media select rid, m::uuid from jsonb_object_keys(doc->'media') m;
  update public.publish_state set current_release_id = rid, published_at = now() where id;
end $$;

-- page sections: safe links and colors, and referenced files are protected from deletion
alter table public.page_sections add constraint safe_content check (
  coalesce(content->>'button_url','') = '' or content->>'button_url' ~* '^(/($|[^/\\])|#|https?://|mailto:|tel:)');
alter table public.page_sections add constraint safe_style check (
  coalesce(style->>'background','') ~ '^(#[0-9a-fA-F]{6})?$' and coalesce(style->>'text_color','') ~ '^(#[0-9a-fA-F]{6})?$');
create function public.sync_section_media() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.section_media where section_id = new.id;
  insert into public.section_media select new.id, id from public.media_assets where strpos(new.content::text, id::text) > 0;
  return null;
end $$;
create trigger section_media after insert or update on public.page_sections
  for each row execute function public.sync_section_media();

revoke execute on function public.is_live_product(uuid), public.require_live_product(), public.sync_section_media(),
  public.build_catalog_snapshot(), public.build_snapshot(), public.has_unpublished_changes(),
  public.unpublish_site(), public.unpublish_item(text, uuid) from public, anon, authenticated;
grant execute on function public.build_snapshot(), public.has_unpublished_changes(),
  public.unpublish_site(), public.unpublish_item(text, uuid) to authenticated;
