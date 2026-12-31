-- 0009: grants and RLS for commerce

do $$ declare t text; begin
  -- catalogue and settings: staff manage them
  foreach t in array array['store_settings','districts','delivery_statuses','option_types','option_values','product_variants','variant_option_values',
      'variant_prices','product_color_media','customer_notes','shipping_methods',
      'coupons','coupon_products','coupon_categories'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy admin_all on public.%I for all to authenticated
                    using ((select public.is_admin())) with check ((select public.is_admin()))', t);
  end loop;
  -- records that change only through functions: staff read
  foreach t in array array['inventory','stock_movements','customers','customer_addresses','orders','order_items',
      'order_events','payments','payment_events','refunds','coupon_redemptions','email_outbox','carts','cart_items',
      'payment_providers','shipments','shipment_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy admin_read on public.%I for select to authenticated using ((select public.is_admin()))', t);
  end loop;
end $$;

-- staff edit provider settings (adapters are added by migration) and stock warnings
grant update (display_name, instructions, sort_order, is_enabled, is_test_mode, fee_minor, min_order_minor, max_order_minor) on public.payment_providers to authenticated;
create policy admin_update on public.payment_providers for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
grant update (low_stock_threshold) on public.inventory to authenticated;
create policy admin_update on public.inventory for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- shoppers: their own data only
create function public.my_customer_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.customers where user_id = auth.uid();
$$;
grant update (full_name, phone, marketing_consent) on public.customers to authenticated;
create policy own_read on public.customers for select to authenticated using (user_id = (select auth.uid()));
create policy own_update on public.customers for update to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()))
  with check (user_id = (select auth.uid()) or (select public.is_admin()));
grant insert, update, delete on public.customer_addresses to authenticated;
create policy own_all on public.customer_addresses for all to authenticated
  using (customer_id = (select public.my_customer_id())) with check (customer_id = (select public.my_customer_id()));
create policy own_read on public.orders for select to authenticated using (customer_id = (select public.my_customer_id()));
create policy own_read on public.order_items for select to authenticated using
  (exists (select 1 from public.orders o where o.id = order_id and o.customer_id = (select public.my_customer_id())));
create policy own_read on public.shipments for select to authenticated using
  (exists (select 1 from public.orders o where o.id = order_id and o.customer_id = (select public.my_customer_id())));

create policy own_read on public.shipment_events for select to authenticated using
  (exists (select 1 from public.orders o where o.id = order_id and o.customer_id = (select public.my_customer_id())));
grant select on public.delivery_statuses to service_role;

-- function access: start from nothing, then allow exactly what each caller needs
revoke execute on all functions in schema public from public, anon, authenticated, service_role;
grant execute on function public.get_published_site(), public.get_live_catalog() to anon, authenticated, service_role;
grant execute on function public.is_admin(), public.is_owner(), public.build_snapshot(), public.publish_site(text),
  public.rollback_to(bigint), public.reorder(text, uuid[]), public.prune_releases(int),
  public.set_order_status(uuid, text, text), public.record_cod_collected(uuid),
  public.record_refund(uuid, bigint, text, text), public.adjust_stock(uuid, int, text),
  public.add_delivery_update(uuid, text, text, text, text, text), 
  public.my_customer_id(), public.claim_customer() to authenticated;
-- cart, checkout and payments go through the Next.js server (secret key), so they can be rate limited
grant execute on function public.cart_set_item(uuid, uuid, int),
  public.quote_cart(uuid, uuid, text, text, text, text),
  public.place_order(uuid, text, uuid, jsonb, jsonb, text, uuid, bigint, uuid),
  public.record_payment(text, text, uuid, text, bigint, char, boolean),
  public.expire_unpaid_orders(), public.get_order(bigint, uuid) to service_role;
grant select on public.orders, public.order_items, public.payment_providers, public.shipping_methods,
  public.districts, public.store_settings to service_role;
grant select, update on public.email_outbox to service_role;
