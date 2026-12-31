-- 0010: English + Bengali. Base columns are English; i18n = {"bn": {field: text}}. Nothing is auto-translated.
create function public.is_i18n(v jsonb, fields text[]) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'object' or v - 'bn' <> '{}' then false
              when not v ? 'bn' then true
              when jsonb_typeof(v->'bn') <> 'object' then false
              else (v->'bn') - fields = '{}' end;
$$;
do $$ declare r record; begin
  for r in select * from (values
    ('products','name,description'), ('categories','name'), ('option_types','name'), ('option_values','label'),
    ('environments','name'), ('portals','label'), ('outfit_collections','name'), ('outfits','name,description,button_label'),
    ('pages','title'), ('page_sections','content'), ('navigation_items','label'), ('media_assets','alt_text'),
    ('site_settings','announcement_text,footer_description,footer_copyright'),
    ('seo','meta_title,meta_description,meta_keywords,og_title,og_description'),
    ('shipping_methods','name'), ('payment_providers','display_name,instructions'),
    ('delivery_statuses','label'), ('store_settings','tax_label'), ('districts','name')) v(t, f)
  loop
    execute format('alter table public.%I add column i18n jsonb not null default ''{}'' check (public.is_i18n(i18n, %L::text[]))',
                   r.t, string_to_array(r.f, ','));
  end loop;
end $$;
grant update (i18n) on public.payment_providers to authenticated;

alter table public.store_settings add column default_locale text not null default 'en' check (default_locale in ('en','bn'));
create function public.get_default_locale() returns text
language sql stable security definer set search_path = '' as $$ select default_locale from public.store_settings $$;

-- fixed interface text; Bengali is shown only after an admin approves it
create table public.ui_strings (
  key text primary key,
  en text not null,
  bn text not null default '',
  bn_approved boolean not null default false
);
alter table public.ui_strings enable row level security;
revoke all on public.ui_strings from anon, authenticated;
grant select, update on public.ui_strings to authenticated;
create policy admin_all on public.ui_strings for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create function public.get_ui_strings(p_locale text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(key, case when p_locale = 'bn' and bn_approved and bn <> '' then bn else en end), '{}')
  from public.ui_strings;
$$;
insert into public.ui_strings (key, en, bn) values
 ('nav.home','Home','হোম'), ('nav.shop','Shop','শপ'), ('nav.account','Account','অ্যাকাউন্ট'), ('nav.language','Language','ভাষা'),
 ('cart.title','Cart','কার্ট'), ('cart.add','Add to cart','কার্টে যোগ করুন'), ('cart.remove','Remove','সরান'),
 ('cart.empty','Your cart is empty','আপনার কার্ট খালি'), ('product.sold_out','Sold out','স্টক শেষ'),
 ('product.size','Size','সাইজ'), ('product.color','Color','রং'), ('checkout.title','Checkout','চেকআউট'),
 ('checkout.place_order','Place order','অর্ডার করুন'), ('checkout.district','District','জেলা'),
 ('checkout.phone','Mobile number','মোবাইল নম্বর'), ('checkout.total','Total','মোট'),
 ('account.sign_in','Sign in','সাইন ইন'), ('account.orders','My orders','আমার অর্ডার'),
 ('order.pending','Pending','অপেক্ষমাণ'), ('order.confirmed','Confirmed','নিশ্চিত'), ('order.processing','Processing','প্রস্তুত হচ্ছে'),
 ('order.shipped','Shipped','পাঠানো হয়েছে'), ('order.delivered','Delivered','ডেলিভারি সম্পন্ন'),
 ('order.cancelled','Cancelled','বাতিল'), ('order.returned','Returned','ফেরত');

-- orders remember the shopper's language and the product names in both languages
alter table public.carts add column locale text not null default 'en' check (locale in ('en','bn'));
alter table public.orders add column locale text not null default 'en' check (locale in ('en','bn'));
alter table public.order_items add column i18n jsonb not null default '{}';
grant update (locale) on public.carts to service_role;
create function public.copy_locale() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'orders' then
    new.locale := coalesce((select locale from public.carts where id = new.cart_id), new.locale);
  else
    new.i18n := coalesce((select p.i18n from public.products p join public.product_variants v on v.product_id = p.id
                          where v.id = new.variant_id), '{}');
  end if;
  return new;
end $$;
create trigger copy_locale before insert on public.orders for each row execute function public.copy_locale();
create trigger copy_names before insert on public.order_items for each row execute function public.copy_locale();

-- option and delivery-status names travel with each release (row i18n columns already do)
alter function public.build_snapshot() rename to build_base_snapshot;
create function public.build_snapshot() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare doc jsonb := public.build_base_snapshot();
begin
  return doc || jsonb_build_object(
    'optionTypes', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.option_types t),
    'optionValues', (select coalesce(jsonb_agg(to_jsonb(v)), '[]') from public.option_values v),
    'deliveryStatuses', (select coalesce(jsonb_agg(to_jsonb(d)), '[]') from public.delivery_statuses d),
    'mediaI18n', (select coalesce(jsonb_object_agg(id, i18n), '{}') from public.media_assets
                  where i18n <> '{}' and doc->'media' ? id::text));
end $$;
revoke execute on function public.build_base_snapshot(), public.build_snapshot(), public.copy_locale() from public, anon, authenticated;
grant execute on function public.build_snapshot() to authenticated;
revoke execute on function public.get_default_locale(), public.get_ui_strings(text) from public;
grant execute on function public.get_default_locale(), public.get_ui_strings(text) to anon, authenticated, service_role;
