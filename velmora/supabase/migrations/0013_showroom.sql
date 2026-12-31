-- 0013: showroom admin support, add-to-cart, starter layout (all editable rows)
alter table public.bays add column image_media_id uuid references public.media_assets(id) on delete restrict;
alter table public.animation_settings add column id uuid not null default gen_random_uuid() unique;

create function public.cart_add(p_cart uuid, p_variant uuid, p_locale text default 'en') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare cid uuid; qty int := 0;
begin
  if p_cart is not null then
    perform 1 from public.carts where id = p_cart for update;
    select quantity into qty from public.cart_items where cart_id = p_cart and variant_id = p_variant;
  end if;
  cid := public.cart_set_item(p_cart, p_variant, coalesce(qty, 0) + 1);
  update public.carts set locale = case when p_locale = 'bn' then 'bn' else 'en' end where id = cid;
  return jsonb_build_object('cart', cid, 'count', (select sum(quantity) from public.cart_items where cart_id = cid));
end $$;
revoke execute on function public.cart_add(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.cart_add(uuid, uuid, text) to service_role;

insert into public.bays (environment_id, name, pos_x, pos_z, rotation_y, width, sort_order)
select e.id, v.name, v.x, v.z, v.r, 2.6, v.o from public.environments e,
 (values ('Left 1',-3.9,2,90,0), ('Right 1',3.9,2,-90,1), ('Left 2',-3.9,-1.2,90,2),
         ('Right 2',3.9,-1.2,-90,3), ('Left 3',-3.9,-4.4,90,4), ('Right 3',3.9,-4.4,-90,5)) v(name,x,z,r,o)
where e.slug = 'main' and not exists (select 1 from public.bays b where b.environment_id = e.id);

insert into public.ui_strings (key, en, bn) values
 ('showroom.tour','Auto tour','অটো ট্যুর'), ('showroom.stop','Stop tour','ট্যুর থামান'), ('showroom.prev','Previous','আগের'),
 ('showroom.next','Next','পরের'), ('showroom.fitting','Fitting room','ফিটিং রুম'), ('showroom.back','Back to showroom','শোরুমে ফিরুন'),
 ('showroom.loading','Loading showroom','শোরুম লোড হচ্ছে'), ('showroom.simple','Simple view','সাধারণ ভিউ'),
 ('showroom.3d','3D view','থ্রিডি ভিউ'), ('showroom.skip','Enter','প্রবেশ করুন'), ('product.rotate','Rotate','ঘোরান'),
 ('product.choose','Choose options','অপশন বেছে নিন'), ('cart.added','Added to cart','কার্টে যোগ হয়েছে'),
 ('cart.failed','Could not add to cart','কার্টে যোগ করা যায়নি') on conflict (key) do nothing;

-- choosing a new entrance replaces the old one instead of failing
create function public.single_entrance() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'camera_stops' then
    if new.is_default then update public.camera_stops set is_default = false
      where environment_id = new.environment_id and id <> new.id and is_default; end if;
  elsif new.is_entry then
    update public.environments set is_entry = false where id <> new.id and is_entry;
  end if;
  return new;
end $$;
create trigger single_entrance before insert or update on public.camera_stops for each row execute function public.single_entrance();
create trigger single_entrance before insert or update on public.environments for each row execute function public.single_entrance();
