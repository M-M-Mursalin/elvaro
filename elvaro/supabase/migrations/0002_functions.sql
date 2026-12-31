-- Authorisation helpers
create or replace function public.has_permission(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles pr join role_permissions rp on rp.role_id = pr.role_id
                 where pr.id = auth.uid() and pr.status = 'active' and rp.permission_id = p)
$$;
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role_id is not null and status = 'active')
$$;
create or replace function public.is_service() returns boolean language sql stable as $$
  select coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'role', '') = 'service_role'
      or current_user in ('postgres','supabase_admin')
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, phone) values (new.id, new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name',''), coalesce(new.raw_user_meta_data ->> 'phone',''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Stop customers (or under-privileged staff) changing roles / account status
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if; -- service role / SQL console
  if new.role_id is distinct from old.role_id then
    if not has_permission('staff') then raise exception 'Not allowed to change roles'; end if;
    if (new.role_id = 'owner' or old.role_id = 'owner')
       and not exists (select 1 from profiles where id = auth.uid() and role_id = 'owner') then
      raise exception 'Only an owner can grant or remove the owner role'; end if;
    if old.id = auth.uid() then raise exception 'You cannot change your own role'; end if;
  end if;
  if new.status is distinct from old.status and not (has_permission('customers') or has_permission('staff')) then
    raise exception 'Not allowed to change account status'; end if;
  if new.status is distinct from old.status and old.role_id is not null and not has_permission('staff') then
    raise exception 'Not allowed to change a staff account'; end if;
  return new;
end $$;
create trigger guard_profile before update on public.profiles for each row execute function public.guard_profile();

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger touch before update on public.products for each row execute function public.touch_updated_at();
create trigger touch before update on public.orders for each row execute function public.touch_updated_at();

-- Price after automatic discounts
create or replace function public.discounted_price(p_product uuid, p_base numeric) returns numeric
language sql stable security definer set search_path = public as $$
  select greatest(0, p_base - coalesce((
    select max(case when d.type = 'percent' then round(p_base * d.value / 100, 2) else d.value end)
    from discounts d join products p on p.id = p_product
    where d.active and (d.starts_at is null or d.starts_at <= now()) and (d.ends_at is null or d.ends_at > now())
      and (d.scope = 'all'
        or (d.scope = 'product' and d.target_slug = p.slug)
        or (d.scope = 'category' and exists (select 1 from categories c where c.id = p.category_id and c.slug = d.target_slug))
        or (d.scope = 'collection' and exists (select 1 from product_collections pc join collections c on c.id = pc.collection_id
              where pc.product_id = p.id and c.slug = d.target_slug)))
  ), 0))
$$;

-- Quote (p_commit=false) or place (p_commit=true) an order. Server only.
create or replace function public.place_order(payload jsonb, p_commit boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  it record; v record; lines jsonb := '[]'; v_subtotal numeric := 0; v_discount numeric := 0;
  v_ship numeric := 0; v_tax numeric := 0; v_total numeric; v_unit numeric; c coupons%rowtype; z shipping_zones%rowtype;
  v_code text := nullif(upper(trim(payload ->> 'coupon')), ''); coupon_error text; store jsonb;
  v_user uuid := nullif(payload ->> 'user_id','')::uuid; o orders%rowtype; v_district text := coalesce(payload ->> 'district','');
  v_method text := coalesce(payload ->> 'payment_method','cod'); l jsonb;
begin
  if jsonb_typeof(payload -> 'items') <> 'array' or jsonb_array_length(payload -> 'items') = 0 then
    raise exception 'Your bag is empty'; end if;
  if jsonb_array_length(payload -> 'items') > 50 then raise exception 'Too many items'; end if;

  -- lock variants in a stable order to avoid deadlocks / overselling
  for it in select (e ->> 'variant_id')::uuid as variant_id, sum((e ->> 'qty')::int)::int as qty
            from jsonb_array_elements(payload -> 'items') e group by 1 order by 1 loop
    if it.qty < 1 or it.qty > 20 then raise exception 'Invalid quantity'; end if;
    select pv.*, p.name as pname, p.price as pprice, p.sale_price, p.status as pstatus, p.images, p.id as pid
      into v from product_variants pv join products p on p.id = pv.product_id
      where pv.id = it.variant_id for update of pv;
    if not found or v.pstatus <> 'active' or not v.active then raise exception 'An item in your bag is no longer available'; end if;
    if v.stock < it.qty then raise exception 'Only % left of % (%)', v.stock, v.pname, v.size; end if;
    v_unit := discounted_price(v.pid, coalesce(v.price, v.sale_price, v.pprice));
    v_subtotal := v_subtotal + v_unit * it.qty;
    lines := lines || jsonb_build_object('product_id', v.pid, 'variant_id', v.id, 'name', v.pname, 'sku', v.sku,
      'size', v.size, 'color', v.color, 'image', coalesce(v.images -> 0 ->> 'url',''), 'unit_price', v_unit,
      'qty', it.qty, 'line_total', v_unit * it.qty);
  end loop;

  select * into z from shipping_zones where active and v_district = any(districts) order by sort limit 1;
  if not found then select * into z from shipping_zones where active and is_default order by sort limit 1; end if;
  if z.id is null then raise exception 'Delivery is not configured'; end if;
  v_ship := case when z.free_over is not null and v_subtotal >= z.free_over then 0 else z.fee end;

  if v_code is not null then
    select * into c from coupons where code = v_code for update;
    if not found or not c.active then coupon_error := 'This code is not valid';
    elsif c.starts_at > now() then coupon_error := 'This code is not active yet';
    elsif c.ends_at <= now() then coupon_error := 'This code has expired';
    elsif c.usage_limit is not null and c.used_count >= c.usage_limit then coupon_error := 'This code has been fully used';
    elsif v_subtotal < c.min_subtotal then coupon_error := 'Minimum order for this code is ' || c.min_subtotal;
    elsif c.per_user_limit is not null and (
        select count(*) from orders where coupon_code = v_code and status <> 'cancelled'
          and (user_id = v_user or (payload ->> 'phone' <> '' and phone = payload ->> 'phone'))) >= c.per_user_limit
      then coupon_error := 'You have already used this code';
    else
      if c.type = 'percent' then v_discount := round(v_subtotal * c.value / 100, 2);
      elsif c.type = 'fixed' then v_discount := c.value;
      else v_ship := 0; end if;
      if c.max_discount is not null then v_discount := least(v_discount, c.max_discount); end if;
      v_discount := least(v_discount, v_subtotal);
    end if;
    if coupon_error is not null then
      if p_commit then raise exception '%', coupon_error; end if;
      v_code := null;
    end if;
  end if;

  select data into store from content_published where key = 'setting:store';
  if coalesce((store ->> 'taxEnabled')::boolean, false) and not coalesce((store ->> 'taxIncluded')::boolean, true) then
    v_tax := round((v_subtotal - v_discount) * coalesce((store ->> 'taxRate')::numeric, 0) / 100, 2);
  end if;
  v_total := v_subtotal - v_discount + v_ship + v_tax;

  if not p_commit then
    return jsonb_build_object('lines', lines, 'subtotal', v_subtotal, 'discount', v_discount, 'shipping', v_ship,
      'tax', v_tax, 'total', v_total, 'zone', z.name, 'eta', z.eta, 'coupon', v_code, 'coupon_error', coupon_error);
  end if;

  insert into orders (number, user_id, email, name, phone, address, district, city, notes, payment_method,
      payment_status, subtotal, discount, shipping, tax, total, coupon_code, zone_name)
  values ('EL-' || nextval('order_number_seq'), v_user, payload ->> 'email', payload ->> 'name', payload ->> 'phone',
      payload ->> 'address', v_district, payload ->> 'city', coalesce(payload ->> 'notes',''), v_method,
      case when v_method = 'cod' then 'unpaid' else 'pending' end,
      v_subtotal, v_discount, v_ship, v_tax, v_total, v_code, z.name)
  returning * into o;

  for l in select * from jsonb_array_elements(lines) loop
    insert into order_items (order_id, product_id, variant_id, name, sku, size, color, image, unit_price, qty, line_total)
    values (o.id, (l ->> 'product_id')::uuid, (l ->> 'variant_id')::uuid, l ->> 'name', l ->> 'sku', l ->> 'size',
      l ->> 'color', l ->> 'image', (l ->> 'unit_price')::numeric, (l ->> 'qty')::int, (l ->> 'line_total')::numeric);
    update product_variants set stock = stock - (l ->> 'qty')::int where id = (l ->> 'variant_id')::uuid;
    update products set sold_count = sold_count + (l ->> 'qty')::int where id = (l ->> 'product_id')::uuid;
    insert into inventory_movements (variant_id, delta, reason) values ((l ->> 'variant_id')::uuid, -(l ->> 'qty')::int, 'Order ' || o.number);
  end loop;
  if v_code is not null then update coupons set used_count = used_count + 1 where code = v_code; end if;
  insert into order_events (order_id, label) values (o.id, 'Order placed');
  return jsonb_build_object('id', o.id, 'number', o.number, 'token', o.access_token, 'total', o.total);
end $$;

-- Status changes: history + stock restoration
create or replace function public.on_order_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    if old.status in ('cancelled','returned') then raise exception 'A % order cannot be reopened', old.status; end if;
    insert into order_events (order_id, label) values (new.id, 'Status: ' || new.status);
    if new.status in ('cancelled','returned') and not old.stock_restored then
      update product_variants pv set stock = pv.stock + i.qty from order_items i where i.order_id = new.id and i.variant_id = pv.id;
      update products p set sold_count = greatest(0, p.sold_count - s.q) from
        (select product_id, sum(qty) q from order_items where order_id = new.id group by 1) s where p.id = s.product_id;
      insert into inventory_movements (variant_id, delta, reason, actor)
        select variant_id, qty, new.status || ' ' || new.number, auth.uid() from order_items where order_id = new.id and variant_id is not null;
      if new.coupon_code is not null and new.status = 'cancelled' then
        update coupons set used_count = greatest(0, used_count - 1) where code = new.coupon_code; end if;
      new.stock_restored := true;
    end if;
  end if;
  if new.payment_status is distinct from old.payment_status then
    insert into order_events (order_id, label) values (new.id, 'Payment: ' || replace(new.payment_status,'_',' '));
  end if;
  if new.tracking_code is distinct from old.tracking_code and new.tracking_code <> '' then
    insert into order_events (order_id, label) values (new.id, 'Tracking: ' || trim(new.courier || ' ' || new.tracking_code));
  end if;
  return new;
end $$;
create trigger on_order_change before update on public.orders for each row execute function public.on_order_change();

create or replace function public.adjust_stock(p_variant uuid, p_delta int, p_reason text) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not has_permission('products') then raise exception 'Not allowed'; end if;
  update product_variants set stock = stock + p_delta where id = p_variant returning stock into n;
  insert into inventory_movements (variant_id, delta, reason, actor) values (p_variant, p_delta, p_reason, auth.uid());
  return n;
end $$;

-- Publishing
create or replace function public.publish_key(p_key text) returns int
language plpgsql security definer set search_path = public as $$
declare d jsonb; n int;
begin
  select data into d from content_drafts where key = p_key for update;
  if d is null then raise exception 'Nothing to publish'; end if;
  insert into content_published (key, data) values (p_key, d)
    on conflict (key) do update set data = excluded.data, version = content_published.version + 1, published_at = now()
    returning version into n;
  insert into content_versions (key, version, data, published_by) values (p_key, n, d, auth.uid());
  update content_drafts set publish_at = null where key = p_key;
  return n;
end $$;
-- Store, payment, notification and maintenance settings need 'settings'; everything else needs 'content'.
create or replace function public.can_edit_content(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select has_permission(case when p_key in ('setting:store','setting:payments','setting:notifications','setting:maintenance') then 'settings' else 'content' end)
$$;

create or replace function public.publish_content(p_key text) returns int
language plpgsql security definer set search_path = public as $$
begin
  if not can_edit_content(p_key) then raise exception 'Not allowed'; end if;
  return publish_key(p_key);
end $$;
create or replace function public.publish_due_content() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select key from content_drafts where publish_at <= now() for update skip locked loop
    perform publish_key(r.key); n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.rate_limit(p_bucket text, p_max int, p_seconds int) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into rate_limits values (p_bucket, 1, now())
  on conflict (bucket) do update set
    hits = case when rate_limits.window_start < now() - make_interval(secs => p_seconds) then 1 else rate_limits.hits + 1 end,
    window_start = case when rate_limits.window_start < now() - make_interval(secs => p_seconds) then now() else rate_limits.window_start end
  returning hits into n;
  return n <= p_max;
end $$;

-- Dashboard / reports (Asia/Dhaka calendar)
create or replace function public.dashboard_stats(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb; today date := (now() at time zone 'Asia/Dhaka')::date;
begin
  if not has_permission('dashboard') then raise exception 'Not allowed'; end if;
  with o as (select *, (created_at at time zone 'Asia/Dhaka')::date d from orders),
  live as (select * from o where status not in ('cancelled','returned'))
  select jsonb_build_object(
    'revenue', (select coalesce(sum(total),0) from live where payment_status = 'paid' or status in ('delivered','completed')),
    'sales_today', (select coalesce(sum(total),0) from live where d = today),
    'sales_month', (select coalesce(sum(total),0) from live where date_trunc('month', d) = date_trunc('month', today)),
    'orders', (select count(*) from o),
    'pending', (select count(*) from o where status = 'pending'),
    'completed', (select count(*) from o where status in ('delivered','completed')),
    'cancelled', (select count(*) from o where status = 'cancelled'),
    'customers', (select count(*) from profiles where role_id is null),
    'new_customers', (select count(*) from profiles where role_id is null and created_at > now() - interval '30 days'),
    'returning_customers', (select count(*) from (select phone from live group by phone having count(*) > 1) x),
    'products', (select count(*) from products where status <> 'archived'),
    'low_stock', (select count(*) from product_variants v join products p on p.id = v.product_id where p.status = 'active' and v.stock <= v.low_stock),
    'average_order', (select coalesce(round(avg(total),2),0) from live),
    'by_status', (select coalesce(jsonb_object_agg(status, n),'{}') from (select status, count(*) n from o group by 1) s),
    'by_method', (select coalesce(jsonb_object_agg(payment_method, n),'{}') from (select payment_method, count(*) n from live group by 1) s),
    'series', (select jsonb_agg(jsonb_build_object('day', g::date, 'sales', coalesce(s.t,0), 'orders', coalesce(s.n,0)) order by g)
               from generate_series(today - (p_days - 1), today, interval '1 day') g
               left join (select d, sum(total) t, count(*) n from live group by d) s on s.d = g::date),
    'best_sellers', (select coalesce(jsonb_agg(x),'[]') from (select i.name, sum(i.qty) qty, sum(i.line_total) total
               from order_items i join live on live.id = i.order_id group by i.name order by 2 desc limit 6) x),
    'districts', (select coalesce(jsonb_agg(x),'[]') from (select district, count(*) n, sum(total) total from live group by 1 order by 3 desc limit 8) x)
  ) into r;
  return r;
end $$;

revoke execute on function public.place_order(jsonb, boolean), public.publish_key(text), public.publish_due_content(),
  public.rate_limit(text,int,int), public.discounted_price(uuid,numeric) from public, anon, authenticated;
grant execute on function public.place_order(jsonb, boolean), public.publish_due_content(), public.rate_limit(text,int,int),
  public.discounted_price(uuid,numeric) to service_role;
