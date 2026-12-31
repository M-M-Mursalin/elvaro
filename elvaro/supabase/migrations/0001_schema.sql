-- ELVARO schema
create extension if not exists pgcrypto;

create table public.roles (id text primary key, name text not null, description text not null default '');
create table public.permissions (id text primary key, description text not null default '');
create table public.role_permissions (
  role_id text references public.roles on delete cascade,
  permission_id text references public.permissions on delete cascade,
  primary key (role_id, permission_id));

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text, full_name text not null default '', phone text not null default '',
  role_id text references public.roles on delete set null,
  status text not null default 'active' check (status in ('active','blocked')),
  marketing_opt_in boolean not null default false,
  created_at timestamptz not null default now());

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  label text not null default 'Home', name text not null, phone text not null,
  district text not null, city text not null, line1 text not null, postal text not null default '',
  is_default boolean not null default false, created_at timestamptz not null default now());

create table public.categories (
  id uuid primary key default gen_random_uuid(), slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null, name_bn text not null default '', description text not null default '',
  image text not null default '', sort int not null default 0, visible boolean not null default true,
  seo_title text not null default '', seo_description text not null default '');

create table public.collections (
  id uuid primary key default gen_random_uuid(), slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null, name_bn text not null default '', description text not null default '',
  image text not null default '', season text not null default '', sort int not null default 0,
  visible boolean not null default true, seo_title text not null default '', seo_description text not null default '');

create table public.products (
  id uuid primary key default gen_random_uuid(), slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null check (length(name) > 0), name_bn text not null default '',
  description text not null default '', description_bn text not null default '', material text not null default '',
  price numeric(12,2) not null check (price >= 0),
  sale_price numeric(12,2) check (sale_price >= 0),
  sku text not null default '', category_id uuid references public.categories on delete set null,
  tags text[] not null default '{}', images jsonb not null default '[]' check (jsonb_typeof(images) = 'array'),
  status text not null default 'draft' check (status in ('draft','active','archived')),
  featured boolean not null default false, sold_count int not null default 0,
  seo_title text not null default '', seo_description text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (sale_price is null or sale_price < price));
create index on public.products (category_id);
create index on public.products (status, created_at desc);

create table public.product_collections (
  product_id uuid references public.products on delete cascade,
  collection_id uuid references public.collections on delete cascade,
  primary key (product_id, collection_id));

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products on delete cascade,
  size text not null default 'One size', color text not null default 'Default', color_hex text not null default '#888888',
  sku text not null unique, stock int not null default 0 check (stock >= 0),
  low_stock int not null default 5, price numeric(12,2) check (price >= 0), active boolean not null default true,
  unique (product_id, size, color));

create table public.inventory_movements (
  id bigint generated always as identity primary key,
  variant_id uuid not null references public.product_variants on delete cascade,
  delta int not null, reason text not null, actor uuid, created_at timestamptz not null default now());

create table public.looks (
  id uuid primary key default gen_random_uuid(), name text not null, image text not null,
  sort int not null default 0, visible boolean not null default true);
create table public.look_hotspots (
  id uuid primary key default gen_random_uuid(),
  look_id uuid not null references public.looks on delete cascade,
  product_id uuid not null references public.products on delete cascade,
  x numeric(5,2) not null check (x between 0 and 100), y numeric(5,2) not null check (y between 0 and 100),
  sort int not null default 0);

create table public.coupons (
  id uuid primary key default gen_random_uuid(), code text not null unique check (code = upper(code)),
  type text not null check (type in ('percent','fixed','free_shipping')),
  value numeric(12,2) not null default 0 check (value >= 0), min_subtotal numeric(12,2) not null default 0,
  max_discount numeric(12,2), starts_at timestamptz, ends_at timestamptz,
  usage_limit int, per_user_limit int, used_count int not null default 0, active boolean not null default true,
  check (type <> 'percent' or value <= 100));

create table public.discounts (
  id uuid primary key default gen_random_uuid(), name text not null,
  type text not null check (type in ('percent','fixed')), value numeric(12,2) not null check (value >= 0),
  scope text not null default 'all' check (scope in ('all','category','collection','product')),
  target_slug text not null default '', starts_at timestamptz, ends_at timestamptz,
  active boolean not null default true, check (type <> 'percent' or value <= 100));

create table public.shipping_zones (
  id uuid primary key default gen_random_uuid(), name text not null, districts text[] not null default '{}',
  fee numeric(12,2) not null check (fee >= 0), free_over numeric(12,2), eta text not null default '',
  is_default boolean not null default false, active boolean not null default true, sort int not null default 0);

create sequence public.order_number_seq start 1001;
create table public.orders (
  id uuid primary key default gen_random_uuid(), number text not null unique,
  user_id uuid references public.profiles on delete set null,
  email text not null, name text not null, phone text not null, address text not null,
  district text not null, city text not null, notes text not null default '',
  status text not null default 'pending' check (status in ('pending','confirmed','processing','shipped','delivered','completed','cancelled','returned')),
  payment_method text not null check (payment_method in ('cod','bkash','nagad','sslcommerz')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','pending','paid','failed','refunded','partially_refunded')),
  courier text not null default '', tracking_code text not null default '',
  subtotal numeric(12,2) not null, discount numeric(12,2) not null default 0,
  shipping numeric(12,2) not null default 0, tax numeric(12,2) not null default 0, total numeric(12,2) not null,
  coupon_code text, zone_name text not null default '',
  access_token uuid not null default gen_random_uuid(), stock_restored boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index on public.orders (created_at desc);
create index on public.orders (user_id);
create index on public.orders (status);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  product_id uuid references public.products on delete set null,
  variant_id uuid references public.product_variants on delete set null,
  name text not null, sku text not null, size text not null, color text not null, image text not null default '',
  unit_price numeric(12,2) not null, qty int not null check (qty > 0), line_total numeric(12,2) not null);
create index on public.order_items (order_id);

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders on delete cascade,
  label text not null, created_at timestamptz not null default now());
create table public.order_notes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  author_id uuid references public.profiles on delete set null, body text not null,
  created_at timestamptz not null default now());

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  provider text not null, status text not null default 'initiated', amount numeric(12,2) not null,
  provider_ref text, raw jsonb, created_at timestamptz not null default now());

create table public.returns (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  user_id uuid references public.profiles on delete set null,
  type text not null check (type in ('return','exchange','refund')),
  status text not null default 'requested' check (status in ('requested','approved','rejected','received','completed')),
  reason text not null, refund_amount numeric(12,2) check (refund_amount >= 0),
  admin_note text not null default '', created_at timestamptz not null default now());

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products on delete cascade,
  user_id uuid references public.profiles on delete set null,
  author text not null, rating int not null check (rating between 1 and 5),
  body text not null check (length(body) between 3 and 2000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(), unique (product_id, user_id));

create table public.wishlists (
  user_id uuid references public.profiles on delete cascade,
  product_id uuid references public.products on delete cascade,
  created_at timestamptz not null default now(), primary key (user_id, product_id));

create table public.customer_notes (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles on delete cascade,
  author_id uuid references public.profiles on delete set null, body text not null,
  created_at timestamptz not null default now());

create table public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(), email text not null unique,
  status text not null default 'subscribed' check (status in ('subscribed','unsubscribed')),
  created_at timestamptz not null default now());
create table public.contact_messages (
  id uuid primary key default gen_random_uuid(), name text not null, email text not null,
  phone text not null default '', message text not null,
  status text not null default 'new' check (status in ('new','replied','closed')),
  created_at timestamptz not null default now());

create table public.banners (
  id uuid primary key default gen_random_uuid(), title text not null, subtitle text not null default '',
  image text not null default '', href text not null default '/shop', cta text not null default 'Shop now',
  starts_at timestamptz, ends_at timestamptz, active boolean not null default true, sort int not null default 0);
create table public.popups (
  id uuid primary key default gen_random_uuid(), title text not null, body text not null default '',
  image text not null default '', href text not null default '', cta text not null default '',
  delay_seconds int not null default 5, frequency_days int not null default 7,
  starts_at timestamptz, ends_at timestamptz, active boolean not null default false);

create table public.blog_posts (
  id uuid primary key default gen_random_uuid(), slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title text not null, excerpt text not null default '', body text not null default '', cover text not null default '',
  status text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz, seo_title text not null default '', seo_description text not null default '',
  created_at timestamptz not null default now());

create table public.media (
  id uuid primary key default gen_random_uuid(), url text not null, path text not null, name text not null,
  size int not null, mime text not null, created_at timestamptz not null default now());

-- Editable content (theme, header, footer, pages ...) with draft / publish / history
create table public.content_drafts (
  key text primary key check (key ~ '^(page|setting):[a-z0-9-]+$'),
  data jsonb not null, publish_at timestamptz, updated_at timestamptz not null default now());
create table public.content_published (
  key text primary key, data jsonb not null, version int not null default 1,
  published_at timestamptz not null default now());
create table public.content_versions (
  id bigint generated always as identity primary key, key text not null, version int not null,
  data jsonb not null, published_by uuid, created_at timestamptz not null default now());
create index on public.content_versions (key, version desc);

create table public.admin_activity_logs (
  id bigint generated always as identity primary key, actor_id uuid, actor_email text,
  action text not null, entity text not null, entity_id text, details jsonb,
  created_at timestamptz not null default now());

create table public.rate_limits (bucket text primary key, hits int not null, window_start timestamptz not null);
