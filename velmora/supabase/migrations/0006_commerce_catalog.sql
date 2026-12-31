-- 0006: Bangladesh store: tax, variants, prices (BDT, in paisa), stock, customers, shipping, coupons, payments
create table public.store_settings (
  id boolean primary key default true check (id),
  tax_label text not null default 'VAT',
  tax_rate_bps int not null default 0 check (tax_rate_bps between 0 and 5000),
  prices_include_tax boolean not null default true
);
create table public.districts (name text primary key);
insert into public.districts values ('Bagerhat'),('Bandarban'),('Barguna'),('Barishal'),('Bhola'),('Bogura'),('Brahmanbaria'),('Chandpur'),('Chapai Nawabganj'),('Chattogram'),('Chuadanga'),('Cox''s Bazar'),('Cumilla'),('Dhaka'),('Dinajpur'),('Faridpur'),('Feni'),('Gaibandha'),('Gazipur'),('Gopalganj'),('Habiganj'),('Jamalpur'),('Jashore'),('Jhalokathi'),('Jhenaidah'),('Joypurhat'),('Khagrachhari'),('Khulna'),('Kishoreganj'),('Kurigram'),('Kushtia'),('Lakshmipur'),('Lalmonirhat'),('Madaripur'),('Magura'),('Manikganj'),('Meherpur'),('Moulvibazar'),('Munshiganj'),('Mymensingh'),('Naogaon'),('Narail'),('Narayanganj'),('Narsingdi'),('Natore'),('Netrokona'),('Nilphamari'),('Noakhali'),('Pabna'),('Panchagarh'),('Patuakhali'),('Pirojpur'),('Rajbari'),('Rajshahi'),('Rangamati'),('Rangpur'),('Satkhira'),('Shariatpur'),('Sherpur'),('Sirajganj'),('Sunamganj'),('Sylhet'),('Tangail'),('Thakurgaon');

-- ── Variations ──────────────────────────────────────────────
alter table public.products drop column price_minor, drop column currency;

create table public.option_types (                  -- Size, Color, Fit ...
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  kind text not null default 'text' check (kind in ('text','color')),
  sort_order int not null default 0
);
create table public.option_values (
  id uuid primary key default gen_random_uuid(),
  option_type_id uuid not null references public.option_types(id) on delete cascade,
  label text not null,
  swatch public.hex_color,
  sort_order int not null default 0,
  unique (option_type_id, label),
  unique (id, option_type_id)
);
create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  sku text not null unique,
  weight_g int not null default 0 check (weight_g >= 0),
  option_key text,                                  -- maintained by trigger
  is_active boolean not null default true,
  sort_order int not null default 0,
  updated_at timestamptz not null default now(),
  unique (product_id, option_key)                   -- no duplicate size/color combination
);
create table public.variant_option_values (
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  option_type_id uuid not null,
  option_value_id uuid not null,
  primary key (variant_id, option_type_id),
  foreign key (option_value_id, option_type_id) references public.option_values(id, option_type_id) on delete restrict
);
create function public.set_option_key() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v uuid := case when tg_op = 'DELETE' then old.variant_id else new.variant_id end;
begin
  update public.product_variants set option_key =
    (select string_agg(option_value_id::text, ',' order by option_value_id) from public.variant_option_values where variant_id = v)
  where id = v;
  return null;
end $$;
create trigger option_key after insert or update or delete on public.variant_option_values
  for each row execute function public.set_option_key();

create table public.variant_prices (
  variant_id uuid primary key references public.product_variants(id) on delete cascade,
  price_minor bigint not null check (price_minor >= 0),
  compare_at_minor bigint check (compare_at_minor > price_minor)
);

-- garment photos per color (optional; otherwise the product photos are used)
create table public.product_color_media (
  product_id uuid not null references public.products(id) on delete cascade,
  option_value_id uuid not null references public.option_values(id) on delete cascade,
  front_media_id uuid not null references public.media_assets(id) on delete restrict,
  back_media_id uuid references public.media_assets(id) on delete restrict,
  primary key (product_id, option_value_id)
);

-- ── Inventory ───────────────────────────────────────────────
create table public.inventory (
  variant_id uuid primary key references public.product_variants(id) on delete cascade,
  on_hand int not null default 0 check (on_hand >= 0),
  reserved int not null default 0 check (reserved >= 0),
  low_stock_threshold int not null default 3,
  check (reserved <= on_hand)                       -- overselling is impossible
);
create table public.stock_movements (
  id bigint generated always as identity primary key,
  variant_id uuid references public.product_variants(id) on delete set null,
  delta int not null, reason text not null, order_id uuid, actor uuid,
  created_at timestamptz not null default now()
);
create function public.create_inventory_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin insert into public.inventory (variant_id) values (new.id); return null; end $$;
create trigger new_variant_inventory after insert on public.product_variants
  for each row execute function public.create_inventory_row();

-- ── Customers ───────────────────────────────────────────────
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,   -- null = guest
  email text not null check (email = lower(email)),
  full_name text not null default '',
  phone text,
  marketing_consent boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index customers_one_guest_per_email on public.customers (email) where user_id is null;

create table public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  line1 text not null, line2 text, city text not null, district text not null references public.districts(name), postal_code text,
  is_default boolean not null default false
);
create table public.customer_notes (                -- staff only
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  note text not null,
  created_at timestamptz not null default now()
);

-- ── Shipping: inside / outside Dhaka ───────────────────────
create table public.shipping_methods (
  id uuid primary key default gen_random_uuid(),
  area text not null check (area in ('inside_dhaka','outside_dhaka')),
  name text not null, carrier text,
  price_minor bigint not null check (price_minor >= 0),
  free_over_minor bigint check (free_over_minor >= 0),
  max_weight_g int,
  allows_cod boolean not null default true,
  min_days int, max_days int,
  is_enabled boolean not null default false,
  sort_order int not null default 0
);
create table public.delivery_statuses (
  code text primary key,
  label text not null,
  requires_shipped boolean not null default true,
  sets_order_status text check (sets_order_status in ('delivered','returned')),
  is_enabled boolean not null default true,
  sort_order int not null default 0
);

-- ── Discounts ───────────────────────────────────────────────
create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(code) and length(code) between 3 and 40),
  type text not null check (type in ('percent','fixed','free_shipping')),
  percent_bps int check (percent_bps between 1 and 10000),
  amount_minor bigint check (amount_minor > 0),
  min_subtotal_minor bigint,
  max_discount_minor bigint,
  starts_at timestamptz, ends_at timestamptz,
  usage_limit int check (usage_limit > 0),
  per_customer_limit int check (per_customer_limit > 0),
  is_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  check (type <> 'percent' or percent_bps is not null),
  check (type <> 'fixed' or amount_minor is not null)
);
create table public.coupon_products (
  coupon_id uuid not null references public.coupons(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  primary key (coupon_id, product_id)
);
create table public.coupon_categories (
  coupon_id uuid not null references public.coupons(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  primary key (coupon_id, category_id)
);

-- ── Payments (API keys live in Vercel env vars, never here) ──
create table public.payment_providers (
  code text primary key check (code in ('cod','sslcommerz','bkash')),
  display_name text not null,
  instructions text not null default '',
  kind text not null check (kind in ('online','offline')),
  is_enabled boolean not null default false,
  is_test_mode boolean not null default true,
  fee_minor bigint not null default 0 check (fee_minor >= 0),
  min_order_minor bigint, max_order_minor bigint,
  sort_order int not null default 0
);
insert into public.store_settings default values;
insert into public.payment_providers (code,display_name,kind,sort_order) values
 ('cod','Cash on delivery','offline',0), ('sslcommerz','SSLCommerz','online',1), ('bkash','bKash','online',2);
insert into public.shipping_methods (area,name,price_minor,sort_order) values     -- example charges, disabled
 ('inside_dhaka','Inside Dhaka',7000,0), ('outside_dhaka','Outside Dhaka',13000,1);
insert into public.delivery_statuses (code,label,requires_shipped,sets_order_status,sort_order) values
 ('preparing','Preparing',false,null,0), ('handed_to_courier','Handed to courier',true,null,1),
 ('in_transit','In transit',true,null,2), ('out_for_delivery','Out for delivery',true,null,3),
 ('delivered','Delivered',true,'delivered',4), ('delivery_failed','Delivery attempt failed',true,null,5),
 ('returned_to_sender','Returned to sender',true,'returned',6);
