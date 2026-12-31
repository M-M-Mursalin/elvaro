grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to anon, authenticated, service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- staff management policies: table -> permission
do $$ declare r record; begin
  for r in select * from (values
    ('categories','products'),('collections','products'),('products','products'),('product_collections','products'),
    ('product_variants','products'),('inventory_movements','products'),('looks','content'),('look_hotspots','content'),
    ('coupons','marketing'),('discounts','marketing'),('banners','marketing'),('popups','marketing'),
    ('newsletter_subscribers','marketing'),('contact_messages','customers'),('customer_notes','customers'),
    ('shipping_zones','settings'),('orders','orders'),('order_items','orders'),('order_events','orders'),
    ('order_notes','orders'),('payments','orders'),('returns','orders'),('reviews','content'),('blog_posts','content'),
    ('media','content'),('roles','staff'),('permissions','staff'),('role_permissions','staff')
  ) as x(t, p) loop
    execute format('create policy staff_all on public.%I for all to authenticated using (public.has_permission(%L)) with check (public.has_permission(%L))', r.t, r.p, r.p);
  end loop;
end $$;
create policy product_media on public.media for all to authenticated using (public.has_permission('products')) with check (public.has_permission('products'));
create policy staff_read on public.roles for select to authenticated using (public.is_staff());
create policy staff_read on public.permissions for select to authenticated using (public.is_staff());
create policy staff_read on public.role_permissions for select to authenticated using (public.is_staff());
create policy staff_read on public.products for select to authenticated using (public.is_staff());
create policy staff_read on public.product_variants for select to authenticated using (public.is_staff());

-- public storefront reads
create policy public_read on public.categories for select using (visible);
create policy public_read on public.collections for select using (visible);
create policy public_read on public.products for select using (status = 'active');
create policy public_read on public.product_collections for select using (true);
create policy public_read on public.product_variants for select using (active and exists (select 1 from public.products p where p.id = product_id and p.status = 'active'));
create policy public_read on public.looks for select using (visible);
create policy public_read on public.look_hotspots for select using (true);
create policy public_read on public.shipping_zones for select using (active);
create policy public_read on public.banners for select using (active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
create policy public_read on public.popups for select using (active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
create policy public_read on public.blog_posts for select using (status = 'published' and (published_at is null or published_at <= now()));
create policy public_read on public.reviews for select using (status = 'approved' or user_id = auth.uid());
create policy public_read on public.content_published for select using (true);
create policy discounts_read on public.discounts for select using (active);

-- content drafts / history
create policy content_drafts_staff on public.content_drafts for all to authenticated
  using (public.can_edit_content(key)) with check (public.can_edit_content(key));
create policy versions_read on public.content_versions for select to authenticated
  using (public.can_edit_content(key));

-- customers
create policy own_profile on public.profiles for select to authenticated using (id = auth.uid() or public.has_permission('customers') or public.has_permission('staff') or public.has_permission('orders'));
create policy own_profile_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.has_permission('customers') or public.has_permission('staff'))
  with check (id = auth.uid() or public.has_permission('customers') or public.has_permission('staff'));
create policy own_addresses on public.addresses for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy staff_addresses on public.addresses for select to authenticated using (public.has_permission('customers'));
create policy own_orders on public.orders for select to authenticated using (user_id = auth.uid());
create policy own_items on public.order_items for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
create policy own_events on public.order_events for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
create policy own_wishlist on public.wishlists for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_review_insert on public.reviews for insert to authenticated with check (user_id = auth.uid() and status = 'pending');
create policy own_returns_read on public.returns for select to authenticated using (user_id = auth.uid());
create policy own_returns_insert on public.returns for insert to authenticated with check (
  user_id = auth.uid() and status = 'requested' and refund_amount is null and admin_note = ''
  and exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid() and o.status in ('delivered','completed')));

-- activity log: staff append as themselves, only 'logs' can read, nobody edits
create policy log_insert on public.admin_activity_logs for insert to authenticated with check (public.is_staff() and actor_id = auth.uid());
create policy log_read on public.admin_activity_logs for select to authenticated using (public.has_permission('logs'));

-- reference data
insert into public.permissions (id, description) values
 ('dashboard','View dashboard and reports'),('products','Products, categories, inventory'),('orders','Orders, returns, payments'),
 ('customers','Customers and messages'),('content','Pages, theme, navigation, blog, reviews'),('marketing','Coupons, discounts, banners, newsletter'),
 ('settings','Store, shipping, payment, tax settings'),('staff','Staff accounts and roles'),('logs','Activity log and backups');
insert into public.roles (id, name, description) values
 ('owner','Owner','Full access'),('manager','Manager','Everything except staff accounts'),
 ('fulfilment','Fulfilment','Orders and customers'),('editor','Editor','Content, marketing and products');
insert into public.role_permissions
  select 'owner', id from public.permissions
  union all select 'manager', id from public.permissions where id <> 'staff'
  union all select 'fulfilment', unnest(array['dashboard','orders','customers'])
  union all select 'editor', unnest(array['dashboard','content','marketing','products']);

-- storage bucket for uploads (Supabase Storage)
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('media','media', true, 5242880, array['image/jpeg','image/png','image/webp','image/avif'])
    on conflict (id) do nothing;
    execute $p$ create policy media_staff_write on storage.objects for insert to authenticated
      with check (bucket_id = 'media' and (public.has_permission('content') or public.has_permission('products'))) $p$;
    execute $p$ create policy media_staff_delete on storage.objects for delete to authenticated
      using (bucket_id = 'media' and (public.has_permission('content') or public.has_permission('products'))) $p$;
  end if;
end $$;
