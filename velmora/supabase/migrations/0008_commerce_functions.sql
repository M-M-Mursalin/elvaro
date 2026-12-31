-- 0008: all money and stock logic. The browser never supplies a price.

-- live price and availability (not part of the published snapshot)
create function public.get_live_catalog() returns jsonb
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
  join public.products pr on pr.id = v.product_id and pr.is_enabled
  join public.variant_prices p on p.variant_id = v.id
  join public.inventory i on i.variant_id = v.id
  where v.is_active;
$$;

create function public.cart_set_item(p_cart uuid, p_variant uuid, p_qty int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare cid uuid := p_cart; free int;
begin
  if cid is null or not exists (select 1 from public.carts where id = cid) then
    insert into public.carts default values returning id into cid;
  end if;
  perform 1 from public.carts where id = cid for update;
  if p_qty <= 0 then
    delete from public.cart_items where cart_id = cid and variant_id = p_variant; return cid;
  end if;
  select i.on_hand - i.reserved into free from public.product_variants v
    join public.products pr on pr.id = v.product_id and pr.is_enabled
    join public.variant_prices p on p.variant_id = v.id
    join public.inventory i on i.variant_id = v.id
    where v.id = p_variant and v.is_active;
  if free is null then raise exception 'item unavailable'; end if;
  if p_qty > free then raise exception 'not enough stock'; end if;
  insert into public.cart_items values (cid, p_variant, p_qty)
    on conflict (cart_id, variant_id) do update set quantity = excluded.quantity;
  update public.carts set updated_at = now() where id = cid;
  return cid;
end $$;

-- single source of truth for totals: used by the cart, checkout and place_order
create function public.quote_cart(p_cart uuid, p_method uuid default null, p_district text default null, p_coupon text default null, p_email text default null, p_provider text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  m public.store_settings; lines jsonb; sub bigint; weight bigint; disc bigint := 0; ship bigint := 0; fee bigint := 0;
  base bigint; eligible jsonb := '[]'; tax numeric; added bigint := 0; c public.coupons;
  r record; pp record; restricted boolean; method_name text; cod_ok boolean;
begin
  if not exists (select 1 from public.carts where id = p_cart) then raise exception 'cart not found'; end if;
  select * into m from public.store_settings;
  if p_district is not null and not exists (select 1 from public.districts where name = p_district) then
    raise exception 'choose a valid district';
  end if;

  select jsonb_agg(jsonb_build_object(
      'variantId', v.id, 'productId', pr.id, 'name', pr.name, 'sku', v.sku, 'quantity', ci.quantity,
      'unitPrice', p.price_minor, 'lineTotal', p.price_minor * ci.quantity,
      'label', coalesce((select string_agg(o.label, ' / ' order by t.sort_order) from public.variant_option_values x
                  join public.option_values o on o.id = x.option_value_id
                  join public.option_types t on t.id = x.option_type_id where x.variant_id = v.id), ''),
      'available', coalesce(pr.is_enabled and v.is_active and p.price_minor is not null and i.on_hand - i.reserved >= ci.quantity, false))
      order by pr.name, v.sku),
    sum(p.price_minor * ci.quantity), sum(v.weight_g * ci.quantity)
  into lines, sub, weight
  from public.cart_items ci
  join public.product_variants v on v.id = ci.variant_id
  join public.products pr on pr.id = v.product_id
  left join public.inventory i on i.variant_id = v.id
  left join public.variant_prices p on p.variant_id = v.id
  where ci.cart_id = p_cart;
  if lines is null then raise exception 'cart is empty'; end if;
  if exists (select 1 from jsonb_array_elements(lines) l where not (l->>'available')::boolean) then
    raise exception 'an item in your cart is no longer available';
  end if;

  if nullif(trim(p_coupon), '') is not null then
    select * into c from public.coupons where code = upper(trim(p_coupon)) and is_enabled
      and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now());
    if c.id is null then raise exception 'coupon is not valid'; end if;
    if c.min_subtotal_minor is not null and sub < c.min_subtotal_minor then raise exception 'order is below the coupon minimum'; end if;
    if c.usage_limit is not null and (select count(*) from public.coupon_redemptions where coupon_id = c.id) >= c.usage_limit then
      raise exception 'coupon has been used up';
    end if;
    if c.per_customer_limit is not null and p_email is not null and
       (select count(*) from public.coupon_redemptions where coupon_id = c.id and email = lower(p_email)) >= c.per_customer_limit then
      raise exception 'coupon already used';
    end if;
    restricted := exists (select 1 from public.coupon_products where coupon_id = c.id)
               or exists (select 1 from public.coupon_categories where coupon_id = c.id);
    select coalesce(sum((l->>'lineTotal')::bigint), 0), coalesce(jsonb_agg(l->>'variantId'), '[]') into base, eligible
    from jsonb_array_elements(lines) l join public.products pr on pr.id = (l->>'productId')::uuid
    where not restricted
       or exists (select 1 from public.coupon_products x where x.coupon_id = c.id and x.product_id = pr.id)
       or exists (select 1 from public.coupon_categories x where x.coupon_id = c.id and x.category_id = pr.category_id);
    if base = 0 then raise exception 'coupon does not apply to these items'; end if;
    disc := case c.type when 'percent' then base * c.percent_bps / 10000
                        when 'fixed' then least(c.amount_minor, base) else 0 end;
    if c.max_discount_minor is not null then disc := least(disc, c.max_discount_minor); end if;
  end if;

  if p_method is not null then
    select s.name, s.allows_cod, s.price_minor, s.free_over_minor into r from public.shipping_methods s
    where s.id = p_method and s.is_enabled and (s.max_weight_g is null or weight <= s.max_weight_g)
      and s.area = case when p_district = 'Dhaka' then 'inside_dhaka' else 'outside_dhaka' end;
    if not found then raise exception 'delivery method is not available for this address'; end if;
    method_name := r.name; cod_ok := r.allows_cod;
    ship := case when r.free_over_minor is not null and sub - disc >= r.free_over_minor then 0
                 when c.type = 'free_shipping' then 0 else r.price_minor end;
  end if;

  if p_provider is not null then
    select fee_minor, min_order_minor, max_order_minor, kind into pp
    from public.payment_providers where code = p_provider and is_enabled;
    if not found or sub - disc + ship < coalesce(pp.min_order_minor, 0)
       or (pp.max_order_minor is not null and sub - disc + ship > pp.max_order_minor)
       or (pp.kind = 'offline' and not coalesce(cod_ok, false)) then
      raise exception 'payment method is not available for this order';
    end if;
    fee := pp.fee_minor;
  end if;

  -- tax on goods after discount, plus delivery and fees
  tax := (sub - disc + ship + fee)::numeric * m.tax_rate_bps
         / case when m.prices_include_tax then 10000 + m.tax_rate_bps else 10000 end;
  if not m.prices_include_tax then added := round(tax); end if;

  return jsonb_build_object('currency', 'BDT', 'lines', lines, 'subtotal', sub,
    'discount', disc, 'shipping', ship, 'fee', fee, 'tax', round(tax)::bigint, 'taxAdded', added,
    'taxRate', m.tax_rate_bps, 'taxLabel', m.tax_label, 'pricesIncludeTax', m.prices_include_tax,
    'total', sub - disc + ship + fee + added, 'coupon', c.code, 'shippingMethod', method_name);
end $$;

create function public.place_order(p_cart uuid, p_provider text, p_method uuid, p_contact jsonb,
  p_address jsonb, p_coupon text, p_idempotency uuid, p_expected_total bigint, p_user uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare q jsonb; o public.orders; cust uuid; l jsonb; mail text := lower(trim(p_contact->>'email')); offline boolean;
begin
  perform 1 from public.carts where id = p_cart for update;      -- stops double submits
  if not found then raise exception 'cart not found'; end if;
  select * into o from public.orders where idempotency_key = p_idempotency and cart_id = p_cart;
  if o.id is null then
    if p_provider is null or p_method is null then raise exception 'choose delivery and payment'; end if;
    if coalesce(mail,'') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or coalesce(p_contact->>'phone','') !~ '^(\+?88)?01[3-9][0-9]{8}$'
       or coalesce(trim(p_contact->>'fullName'),'') = '' or coalesce(trim(p_address->>'line1'),'') = ''
       or coalesce(p_address->>'district','') = '' then
      raise exception 'contact and address are incomplete';
    end if;
    perform 1 from public.coupons where code = upper(trim(p_coupon)) for update;   -- enforces usage limits
    q := public.quote_cart(p_cart, p_method, p_address->>'district', p_coupon, mail, p_provider);
    if (q->>'total')::bigint <> p_expected_total then raise exception 'prices changed, please review your order'; end if;

    for l in select value from jsonb_array_elements(q->'lines') order by value->>'variantId' loop
      update public.inventory set reserved = reserved + (l->>'quantity')::int
        where variant_id = (l->>'variantId')::uuid and on_hand - reserved >= (l->>'quantity')::int;
      if not found then raise exception 'not enough stock for %', l->>'name'; end if;
    end loop;

    if p_user is not null then
      insert into public.customers (user_id, email, full_name, phone)
        values (p_user, mail, p_contact->>'fullName', p_contact->>'phone')
        on conflict (user_id) do update set phone = excluded.phone returning id into cust;
    else
      insert into public.customers (email, full_name, phone)
        values (mail, p_contact->>'fullName', p_contact->>'phone')
        on conflict (email) where user_id is null do update set email = excluded.email returning id into cust;
    end if;

    select kind = 'offline' into offline from public.payment_providers where code = p_provider;
    insert into public.orders (idempotency_key, cart_id, customer_id, email, phone, full_name, shipping_address,
      tax_label, prices_include_tax, currency, payment_method, shipping_method_id, shipping_method_name, coupon_code, subtotal_minor,
      discount_minor, shipping_minor, fee_minor, tax_minor, tax_added_minor, total_minor, expires_at)
    values (p_idempotency, p_cart, cust, mail, p_contact->>'phone', p_contact->>'fullName', p_address,
      q->>'taxLabel', (q->>'pricesIncludeTax')::boolean, q->>'currency', p_provider, p_method, q->>'shippingMethod', q->>'coupon', (q->>'subtotal')::bigint,
      (q->>'discount')::bigint, (q->>'shipping')::bigint, (q->>'fee')::bigint, (q->>'tax')::bigint, (q->>'taxAdded')::bigint,
      (q->>'total')::bigint, case when offline then null else now() + interval '30 minutes' end)
    returning * into o;

    insert into public.order_items (order_id, variant_id, product_name, variant_label, sku, unit_price_minor, quantity, line_total_minor, tax_rate_bps)
    select o.id, (x->>'variantId')::uuid, x->>'name', x->>'label', x->>'sku', (x->>'unitPrice')::bigint,
           (x->>'quantity')::int, (x->>'lineTotal')::bigint, (q->>'taxRate')::int from jsonb_array_elements(q->'lines') x;
    insert into public.coupon_redemptions select o.id, id, mail from public.coupons where code = q->>'coupon';
    insert into public.order_events (order_id, status, note) values (o.id, 'pending', 'order placed');
    if offline then
      delete from public.cart_items where cart_id = p_cart;
      insert into public.email_outbox (order_id, template) values (o.id, 'order_received');
    end if;
  end if;
  return jsonb_build_object('orderId', o.id, 'orderNumber', o.order_number, 'accessToken', o.access_token,
                            'total', o.total_minor, 'currency', o.currency);
end $$;

create function public.cancel_and_release(p_order uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.inventory i set reserved = i.reserved - x.quantity
    from public.order_items x where x.order_id = p_order and x.variant_id = i.variant_id;
  delete from public.coupon_redemptions where order_id = p_order;
  update public.orders set status = 'cancelled', expires_at = null,
    needs_attention = needs_attention or payment_status = 'paid'       -- paid: refund needed
    where id = p_order;
  insert into public.order_events (order_id, status, note, actor) values (p_order, 'cancelled', p_note, auth.uid());
  insert into public.email_outbox (order_id, template) values (p_order, 'order_cancelled');
end $$;

create function public.set_order_status(p_order uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  if not public.is_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'order not found'; end if;
  if not coalesce(p_status = any (case o.status
       when 'pending' then array['confirmed','cancelled']
       when 'confirmed' then array['processing','shipped','cancelled']
       when 'processing' then array['shipped','cancelled']
       when 'shipped' then array['delivered','returned']
       when 'delivered' then array['returned'] else array[]::text[] end), false) then
    raise exception 'cannot change % to %', o.status, p_status;
  end if;
  if p_status = 'cancelled' then perform public.cancel_and_release(p_order, p_note); return; end if;
  if o.payment_method <> 'cod' and o.payment_status = 'unpaid' and o.status = 'pending' then
    raise exception 'this online order has not been paid';
  end if;
  if p_status = 'shipped' then
    update public.inventory i set on_hand = i.on_hand - x.quantity, reserved = i.reserved - x.quantity
      from public.order_items x
      where x.order_id = p_order and x.variant_id = i.variant_id;
    insert into public.stock_movements (variant_id, delta, reason, order_id, actor)
      select variant_id, -quantity, 'sale', p_order, auth.uid() from public.order_items where order_id = p_order;
  end if;
  update public.orders set status = p_status where id = p_order;
  insert into public.order_events (order_id, status, note, actor) values (p_order, p_status, p_note, auth.uid());
  insert into public.email_outbox (order_id, template) values (p_order, 'order_' || p_status);
end $$;

-- called by the server only AFTER it has verified the gateway's signature / validation API
create function public.record_payment(p_provider text, p_event_id text, p_order uuid, p_ref text,
  p_amount bigint, p_currency char(3), p_succeeded boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  insert into public.payment_events values (p_provider, p_event_id) on conflict do nothing;
  if not found then return 'duplicate'; end if;
  select * into o from public.orders where id = p_order for update;
  if o.id is null or o.payment_method <> p_provider then raise exception 'order does not match provider'; end if;
  if p_amount <> o.total_minor or p_currency <> o.currency then
    update public.orders set needs_attention = true where id = o.id;
    insert into public.order_events (order_id, note) values (o.id, 'payment amount mismatch: ' || p_ref);
    return 'mismatch';
  end if;
  insert into public.payments (order_id, provider_code, provider_ref, amount_minor, currency, status)
    values (o.id, p_provider, p_ref, p_amount, p_currency, case when p_succeeded then 'paid' else 'failed' end)
    on conflict (provider_code, provider_ref) do update set status = excluded.status
    where public.payments.status = 'failed' and public.payments.order_id = excluded.order_id;
  if o.payment_status not in ('unpaid','failed') then return 'already_settled'; end if;
  if not p_succeeded then
    update public.orders set payment_status = 'failed' where id = o.id;
    return 'failed';
  end if;
  if o.status = 'cancelled' then
    update public.orders set payment_status = 'paid', needs_attention = true where id = o.id;
    return 'paid_after_cancel';
  end if;
  update public.orders set payment_status = 'paid', status = 'confirmed', expires_at = null where id = o.id;
  delete from public.cart_items where cart_id = o.cart_id;
  insert into public.order_events (order_id, status, note) values (o.id, 'confirmed', 'payment received');
  insert into public.email_outbox (order_id, template) values (o.id, 'order_confirmed');
  return 'paid';
end $$;

create function public.expire_unpaid_orders() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select id from public.orders where status = 'pending' and expires_at < now()
           and payment_status <> 'paid' for update skip locked loop
    perform public.cancel_and_release(r.id, 'payment not completed in time'); n := n + 1;
  end loop;
  delete from public.carts where updated_at < now() - interval '60 days';
  return n;
end $$;

create function public.record_cod_collected(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  update public.orders set payment_status = 'paid' where id = p_order and payment_method = 'cod'
    and status in ('shipped','delivered') and payment_status = 'unpaid';
  if not found then raise exception 'order is not awaiting COD payment'; end if;
  insert into public.order_events (order_id, note, actor) values (p_order, 'COD cash collected', auth.uid());
end $$;

-- records a refund already issued at the gateway or in cash
create function public.record_refund(p_order uuid, p_amount bigint, p_ref text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; done bigint;
begin
  if not public.is_owner() then raise exception 'not authorised' using errcode = '42501'; end if;
  select * into o from public.orders where id = p_order for update;
  select coalesce(sum(amount_minor), 0) into done from public.refunds where order_id = p_order;
  if o.id is null or o.payment_status not in ('paid','partially_refunded') or p_amount <= 0 or done + p_amount > o.total_minor then
    raise exception 'refund is not allowed';
  end if;
  insert into public.refunds (order_id, amount_minor, provider_ref, note, actor) values (p_order, p_amount, p_ref, p_note, auth.uid());
  update public.orders set payment_status = case when done + p_amount = total_minor then 'refunded' else 'partially_refunded' end
    where id = p_order;
end $$;

create function public.adjust_stock(p_variant uuid, p_delta int, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  update public.inventory set on_hand = on_hand + p_delta where variant_id = p_variant;
  if not found then raise exception 'variant not found'; end if;
  insert into public.stock_movements (variant_id, delta, reason, actor) values (p_variant, p_delta, p_reason, auth.uid());
end $$;

create function public.add_delivery_update(p_order uuid, p_status text, p_note text default null,
  p_carrier text default null, p_tracking text default null, p_url text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; d public.delivery_statuses;
begin
  if not public.is_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  select * into o from public.orders where id = p_order for update;
  select * into d from public.delivery_statuses where code = p_status and is_enabled;
  if o.id is null or d.code is null then raise exception 'unknown order or delivery status'; end if;
  if o.status = 'cancelled' or o.status = 'pending'
     or (d.requires_shipped and o.status not in ('shipped','delivered','returned')) then
    raise exception 'order is not ready for this delivery status';
  end if;
  insert into public.shipments (order_id, delivery_status, carrier, tracking_number, tracking_url)
    values (p_order, p_status, p_carrier, p_tracking, p_url)
    on conflict (order_id) do update set delivery_status = excluded.delivery_status,
      carrier = coalesce(excluded.carrier, public.shipments.carrier),
      tracking_number = coalesce(excluded.tracking_number, public.shipments.tracking_number),
      tracking_url = coalesce(excluded.tracking_url, public.shipments.tracking_url), updated_at = now();
  insert into public.shipment_events (order_id, delivery_status, note) values (p_order, p_status, p_note);
  if (d.sets_order_status = 'delivered' and o.status = 'shipped')
     or (d.sets_order_status = 'returned' and o.status in ('shipped','delivered')) then
    perform public.set_order_status(p_order, d.sets_order_status, p_note);
  end if;
end $$;

-- guest order tracking
create function public.get_order(p_number bigint, p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(o) - 'idempotency_key' - 'cart_id' - 'needs_attention' || jsonb_build_object('items',
    (select jsonb_agg(to_jsonb(i)) from public.order_items i where i.order_id = o.id),
    'tracking', (select to_jsonb(s) from public.shipments s where s.order_id = o.id),
    'deliveryHistory', (select coalesce(jsonb_agg(jsonb_build_object('status', d.label, 'note', e.note, 'at', e.created_at)
      order by e.id), '[]') from public.shipment_events e join public.delivery_statuses d on d.code = e.delivery_status
      where e.order_id = o.id))
  from public.orders o where o.order_number = p_number and o.access_token = p_token;
$$;

-- after sign-in: create the profile and attach earlier guest orders (verified email only)
create function public.claim_customer() returns uuid
language plpgsql security definer set search_path = '' as $$
declare mail text; cust uuid; guest uuid;
begin
  select lower(email) into mail from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if mail is null then raise exception 'verified email required' using errcode = '42501'; end if;
  select id into cust from public.customers where user_id = auth.uid();
  select id into guest from public.customers where user_id is null and email = mail for update;
  if cust is null and guest is not null then
    update public.customers set user_id = auth.uid() where id = guest; return guest;
  end if;
  if cust is null then
    insert into public.customers (user_id, email) values (auth.uid(), mail) returning id into cust;
  elsif guest is not null then
    update public.orders set customer_id = cust where customer_id = guest;
    delete from public.customers where id = guest;
  end if;
  return cust;
end $$;

-- published snapshot also carries per-color garment photos
alter function public.build_snapshot() rename to build_content_snapshot;
create function public.build_snapshot() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare doc jsonb := public.build_content_snapshot(); colors jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(c)), '[]') into colors from public.product_color_media c
    join public.products p on p.id = c.product_id and p.is_enabled;
  return jsonb_set(doc || jsonb_build_object('productColorMedia', colors), '{media}', (doc->'media') || coalesce((
    select jsonb_object_agg(m.id, jsonb_build_object('bucket', m.bucket, 'path', m.path, 'kind', m.kind,
      'mime', m.mime_type, 'width', m.width, 'height', m.height, 'alt', m.alt_text))
    from public.media_assets m where m.bucket = 'media' and strpos(colors::text, m.id::text) > 0), '{}'));
end $$;

create or replace function public.reorder(p_table text, p_ids uuid[]) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  if p_table not in ('environments','camera_stops','bays','categories','products','placements','outfit_collections',
      'outfits','page_sections','navigation_items','social_links','tour_steps','option_types','option_values',
      'product_variants','shipping_methods') then
    raise exception 'table cannot be reordered';
  end if;
  execute format('update public.%I t set sort_order = v.pos from unnest($1) with ordinality v(id, pos) where t.id = v.id', p_table)
  using p_ids;
end $$;

alter table public.pages add constraint pages_slug_shop check (slug not in ('cart','checkout','account','orders'));
