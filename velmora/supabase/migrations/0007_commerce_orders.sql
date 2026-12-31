-- 0007: carts, orders, payments
create table public.carts (
  id uuid primary key default gen_random_uuid(),     -- secret, kept in an httpOnly cookie
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.cart_items (
  cart_id uuid not null references public.carts(id) on delete cascade,
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  quantity int not null check (quantity between 1 and 99),
  primary key (cart_id, variant_id)
);
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity (start with 1001) unique,
  access_token uuid not null default gen_random_uuid(),     -- guest order tracking
  idempotency_key uuid not null unique,
  cart_id uuid,
  customer_id uuid not null references public.customers(id) on delete restrict,
  email text not null, phone text not null, full_name text not null,
  shipping_address jsonb not null,
  currency char(3) not null default 'BDT' check (currency = 'BDT'),
  tax_label text not null, prices_include_tax boolean not null,
  status text not null default 'pending'
    check (status in ('pending','confirmed','processing','shipped','delivered','cancelled','returned')),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid','paid','failed','partially_refunded','refunded')),
  payment_method text not null references public.payment_providers(code),
  shipping_method_id uuid references public.shipping_methods(id) on delete set null,
  shipping_method_name text not null,
  coupon_code text,
  subtotal_minor bigint not null, discount_minor bigint not null default 0,
  shipping_minor bigint not null default 0, fee_minor bigint not null default 0,
  tax_minor bigint not null default 0, tax_added_minor bigint not null default 0, total_minor bigint not null,
  needs_attention boolean not null default false,
  expires_at timestamptz,                                    -- unpaid online orders
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (total_minor = subtotal_minor - discount_minor + shipping_minor + fee_minor + tax_added_minor)
);
create table public.order_items (                    -- snapshot: survives product edits
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete set null,
  product_name text not null, variant_label text not null, sku text not null,
  unit_price_minor bigint not null, quantity int not null check (quantity > 0),
  line_total_minor bigint not null,
  tax_rate_bps int not null default 0
);
create table public.order_events (                   -- history and internal notes (staff only)
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  status text, note text, actor uuid,
  created_at timestamptz not null default now()
);
create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  delivery_status text not null references public.delivery_statuses(code),
  carrier text, tracking_number text, tracking_url public.safe_url,
  updated_at timestamptz not null default now()
);
create table public.shipment_events (                -- shown to the customer
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  delivery_status text not null references public.delivery_statuses(code),
  note text,
  created_at timestamptz not null default now()
);
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  provider_code text not null references public.payment_providers(code),
  provider_ref text not null,
  amount_minor bigint not null, currency char(3) not null,
  status text not null check (status in ('paid','failed')),
  created_at timestamptz not null default now(),
  unique (provider_code, provider_ref)
);
create table public.payment_events (                 -- webhook replay protection
  provider_code text not null, event_id text not null,
  received_at timestamptz not null default now(),
  primary key (provider_code, event_id)
);
create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  amount_minor bigint not null check (amount_minor > 0),
  provider_ref text, note text, actor uuid,
  created_at timestamptz not null default now()
);
create table public.coupon_redemptions (
  order_id uuid primary key references public.orders(id) on delete cascade,
  coupon_id uuid not null references public.coupons(id) on delete restrict,
  email text not null
);
create table public.email_outbox (                   -- reliable order emails
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  template text not null, attempts int not null default 0,
  sent_at timestamptz, created_at timestamptz not null default now()
);
create index on public.orders (customer_id);
create index on public.orders (status, created_at desc);
create index on public.order_items (order_id);
create index on public.coupon_redemptions (coupon_id, email);
do $$ declare t text; begin
  foreach t in array array['product_variants','coupons','carts','orders'] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;
