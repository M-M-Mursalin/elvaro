-- 0002: draft content (everything the admin edits)

-- ── Global settings ─────────────────────────────────────────
create table public.site_settings (
  id boolean primary key default true check (id),          -- exactly one row
  site_name text not null default 'VELMORA',
  logo_light_id uuid references public.media_assets(id) on delete restrict,
  logo_dark_id  uuid references public.media_assets(id) on delete restrict,
  favicon_id    uuid references public.media_assets(id) on delete restrict,
  intro_media_id uuid references public.media_assets(id) on delete restrict,  -- zip-open jacket
  announcement_text text,
  header jsonb not null default '{"sticky":true,"transparent":true,"height":64,"mobileMenu":"drawer"}',
  footer jsonb not null default '{"enabled":true,"description":"","copyright":"","contact":{}}',
  responsive jsonb not null default '{"mobileBreakpoint":768,"mobileFovBoost":12,"maxDpr":2,"mobileMaxDpr":1.5}',
  updated_at timestamptz not null default now()
);

create table public.theme (
  id boolean primary key default true check (id),
  color_primary   public.hex_color not null default '#123f33',
  color_secondary public.hex_color not null default '#4a1c17',
  color_accent    public.hex_color not null default '#b98a55',
  color_background public.hex_color not null default '#efe3d6',
  color_text      public.hex_color not null default '#1a1411',
  color_button    public.hex_color not null default '#123f33',
  color_button_text public.hex_color not null default '#ffffff',
  color_button_hover public.hex_color not null default '#1c5a49',
  heading_font text not null default 'Inter',
  body_font text not null default 'Inter',
  heading_font_media_id uuid references public.media_assets(id) on delete restrict,
  body_font_media_id uuid references public.media_assets(id) on delete restrict,
  base_font_px smallint not null default 16 check (base_font_px between 12 and 22),
  radius_px smallint not null default 2 check (radius_px between 0 and 40),
  spacing_scale numeric(3,2) not null default 1 check (spacing_scale between 0.5 and 2),
  updated_at timestamptz not null default now()
);

create table public.social_links (
  id uuid primary key default gen_random_uuid(),
  platform text not null,
  url public.safe_url not null,
  sort_order int not null default 0,
  is_enabled boolean not null default true
);

-- ── Showroom ────────────────────────────────────────────────
create table public.environments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug public.slug not null unique,
  is_entry boolean not null default false,
  is_enabled boolean not null default true,
  room_model_id uuid references public.media_assets(id) on delete restrict,  -- optional GLB; else procedural room
  room_width numeric not null default 8 check (room_width > 0),
  room_depth numeric not null default 16 check (room_depth > 0),
  room_height numeric not null default 3.4 check (room_height > 0),
  wall_color public.hex_color not null default '#eadbcb',
  floor_color public.hex_color not null default '#e6cfb4',
  wood_color public.hex_color not null default '#3d130f',
  curtain_color public.hex_color not null default '#10392b',
  exposure numeric not null default 1 check (exposure between 0 and 4),
  fitting_backdrop_id uuid references public.media_assets(id) on delete restrict,
  sort_order int not null default 0,
  updated_at timestamptz not null default now()
);
create unique index environments_one_entry on public.environments (is_entry) where is_entry;

create table public.lights (
  id uuid primary key default gen_random_uuid(),
  environment_id uuid not null references public.environments(id) on delete cascade,
  type text not null check (type in ('ambient','hemisphere','directional','spot','point','rect_area')),
  color public.hex_color not null default '#fff1e0',
  intensity numeric not null default 1 check (intensity >= 0),
  pos_x numeric not null default 0, pos_y numeric not null default 3, pos_z numeric not null default 0,
  cast_shadow boolean not null default false,
  is_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.camera_stops (
  id uuid primary key default gen_random_uuid(),
  environment_id uuid not null references public.environments(id) on delete cascade,
  name text not null,
  pos_x numeric not null, pos_y numeric not null, pos_z numeric not null,
  target_x numeric not null, target_y numeric not null, target_z numeric not null,
  fov numeric not null default 50 check (fov between 15 and 100),
  mobile_override jsonb,           -- {position,target,fov}; null = automatic fit
  is_default boolean not null default false,
  sort_order int not null default 0,
  updated_at timestamptz not null default now(),
  unique (id, environment_id)      -- target for same-environment foreign keys
);
create unique index camera_stops_one_default on public.camera_stops (environment_id) where is_default;

create table public.camera_transitions (
  id uuid primary key default gen_random_uuid(),
  environment_id uuid not null references public.environments(id) on delete cascade,
  from_stop_id uuid not null,
  to_stop_id uuid not null,
  duration_ms int not null default 900 check (duration_ms between 0 and 15000),
  easing text not null default 'power3.inOut',
  path_points jsonb not null default '[]' check (jsonb_typeof(path_points) = 'array'),
  updated_at timestamptz not null default now(),
  unique (from_stop_id, to_stop_id),
  check (from_stop_id <> to_stop_id),
  foreign key (from_stop_id, environment_id) references public.camera_stops(id, environment_id) on delete cascade,
  foreign key (to_stop_id, environment_id) references public.camera_stops(id, environment_id) on delete cascade
);

create table public.bays (
  id uuid primary key default gen_random_uuid(),
  environment_id uuid not null references public.environments(id) on delete cascade,
  name text not null,
  template text not null default 'rail' check (template in ('rail','table','wall')),
  pos_x numeric not null default 0, pos_y numeric not null default 0, pos_z numeric not null default 0,
  rotation_y numeric not null default 0,      -- degrees
  width numeric not null default 2 check (width > 0),
  camera_stop_id uuid,
  is_enabled boolean not null default true,
  sort_order int not null default 0,
  updated_at timestamptz not null default now(),
  unique (id, environment_id),
  foreign key (camera_stop_id, environment_id) references public.camera_stops(id, environment_id)
    on delete set null (camera_stop_id)
);

-- clickable navigation between areas / environments
create table public.portals (
  id uuid primary key default gen_random_uuid(),
  environment_id uuid not null references public.environments(id) on delete cascade,
  label text not null,
  pos_x numeric not null default 0, pos_y numeric not null default 1, pos_z numeric not null default 0,
  target_environment_id uuid not null references public.environments(id) on delete cascade,
  target_stop_id uuid,
  effect text not null default 'fade' check (effect in ('fade','curtain','fly')),
  is_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  foreign key (target_stop_id, target_environment_id) references public.camera_stops(id, environment_id)
    on delete set null (target_stop_id)
);

-- ── Products ────────────────────────────────────────────────
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug public.slug not null unique,
  sort_order int not null default 0
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 160),
  slug public.slug not null unique,
  description text not null default '',
  price_minor bigint check (price_minor >= 0),          -- cents / øre / poisha
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  category_id uuid references public.categories(id) on delete set null,
  front_media_id uuid references public.media_assets(id) on delete restrict,
  back_media_id  uuid references public.media_assets(id) on delete restrict,
  is_featured boolean not null default false,
  is_enabled boolean not null default false,
  sort_order int not null default 0,
  updated_at timestamptz not null default now(),
  check (not is_enabled or front_media_id is not null)  -- cannot go live without a photo
);

create table public.placements (
  id uuid primary key default gen_random_uuid(),
  bay_id uuid not null references public.bays(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  display text not null default 'hanging' check (display in ('hanging','folded','flat')),
  offset_x numeric not null default 0, offset_y numeric not null default 0, offset_z numeric not null default 0,
  rotation_y numeric not null default 0,
  scale numeric not null default 1 check (scale between 0.1 and 5),
  camera_stop_id uuid references public.camera_stops(id) on delete set null,  -- close-up
  sort_order int not null default 0,
  updated_at timestamptz not null default now()
);

-- ── Outfits (fitting room) ──────────────────────────────────
create table public.outfit_collections (
  id uuid primary key default gen_random_uuid(),
  environment_id uuid not null references public.environments(id) on delete cascade,
  name text not null,
  is_enabled boolean not null default true,
  sort_order int not null default 0
);

create table public.outfits (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.outfit_collections(id) on delete cascade,
  name text not null,
  description text not null default '',
  button_label text not null default 'View product',
  button_url public.safe_url,
  model_media_id uuid references public.media_assets(id) on delete restrict,
  curtain_duration_ms int check (curtain_duration_ms between 200 and 6000),  -- null = global
  is_enabled boolean not null default false,
  sort_order int not null default 0,
  updated_at timestamptz not null default now(),
  check (not is_enabled or model_media_id is not null)
);

create table public.outfit_products (
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  sort_order int not null default 0,
  primary key (outfit_id, product_id)
);

-- ── Guided tour (the sequence seen in the video) ────────────
create table public.tour_steps (
  id uuid primary key default gen_random_uuid(),
  environment_id uuid not null references public.environments(id) on delete cascade,
  action text not null check (action in ('move','spin','curtain')),
  camera_stop_id uuid references public.camera_stops(id) on delete cascade,
  placement_id uuid references public.placements(id) on delete cascade,
  outfit_id uuid references public.outfits(id) on delete cascade,
  hold_ms int not null default 800 check (hold_ms between 0 and 20000),
  sort_order int not null default 0,
  check ((action = 'move' and camera_stop_id is not null)
      or (action = 'spin' and placement_id is not null)
      or (action = 'curtain' and outfit_id is not null))
);

-- ── Animation ───────────────────────────────────────────────
create table public.animation_settings (
  key text primary key check (key in
    ('intro_unzip','camera_move','curtain_close','curtain_hold','curtain_open',
     'product_spin','product_enter','hover','scene_transition','page_transition')),
  is_enabled boolean not null default true,
  duration_ms int not null check (duration_ms between 0 and 15000),
  delay_ms int not null default 0 check (delay_ms between 0 and 15000),
  easing text not null default 'power2.inOut',
  params jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

-- ── Pages, sections, navigation, SEO ────────────────────────
create table public.pages (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug public.slug not null unique
    check (slug not in ('admin','api','preview','showroom')),
  is_home boolean not null default false,
  is_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
create unique index pages_one_home on public.pages (is_home) where is_home;

create table public.page_sections (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages(id) on delete cascade,
  type text not null check (type in ('showroom','hero','rich_text','image','video','gallery','product_grid','cta')),
  content jsonb not null default '{}',   -- shape validated per type by Zod
  style jsonb not null default '{}',     -- background, text color, spacing, layout
  animation jsonb not null default '{}',
  is_enabled boolean not null default true,
  sort_order int not null default 0,
  updated_at timestamptz not null default now()
);

-- page sections reference media inside JSON; this table lets the database protect those files
create table public.section_media (
  section_id uuid not null references public.page_sections(id) on delete cascade,
  media_id uuid not null references public.media_assets(id) on delete restrict,
  primary key (section_id, media_id)
);

create table public.navigation_items (
  id uuid primary key default gen_random_uuid(),
  location text not null check (location in ('header','footer')),
  parent_id uuid references public.navigation_items(id) on delete cascade,
  label text not null,
  page_id uuid references public.pages(id) on delete cascade,
  environment_id uuid references public.environments(id) on delete cascade,
  url public.safe_url,
  is_enabled boolean not null default true,
  sort_order int not null default 0,
  check (num_nonnulls(page_id, environment_id, url) = 1)
);

create table public.seo (
  id uuid primary key default gen_random_uuid(),
  page_id uuid unique references public.pages(id) on delete cascade,
  environment_id uuid unique references public.environments(id) on delete cascade,
  meta_title text, meta_description text, meta_keywords text,
  og_title text, og_description text,
  og_image_id uuid references public.media_assets(id) on delete restrict,
  canonical_url public.safe_url,
  noindex boolean not null default false,
  updated_at timestamptz not null default now(),
  check (num_nonnulls(page_id, environment_id) <= 1)
);
create unique index seo_one_default on public.seo ((true)) where page_id is null and environment_id is null;

-- indexes on foreign keys used by joins
create index on public.lights (environment_id);
create index on public.camera_stops (environment_id, sort_order);
create index on public.bays (environment_id, sort_order);
create index on public.placements (bay_id, sort_order);
create index on public.placements (product_id);
create index on public.outfits (collection_id, sort_order);
create index on public.page_sections (page_id, sort_order);
create index on public.tour_steps (environment_id, sort_order);

do $$ declare t text; begin
  for t in select table_name from information_schema.columns
           where table_schema = 'public' and column_name = 'updated_at' loop
    execute format('create trigger touch before update on public.%I
                    for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- a close-up or tour step must point at things in its own showroom
create function public.check_same_environment() returns trigger
language plpgsql set search_path = '' as $$
declare env uuid; ok boolean := true;
begin
  if tg_table_name = 'placements' then
    select environment_id into env from public.bays where id = new.bay_id;
  else
    env := new.environment_id;
    if new.placement_id is not null then
      ok := exists (select 1 from public.placements p join public.bays b on b.id = p.bay_id
                    where p.id = new.placement_id and b.environment_id = env);
    end if;
    if ok and new.outfit_id is not null then
      ok := exists (select 1 from public.outfits o join public.outfit_collections c on c.id = o.collection_id
                    where o.id = new.outfit_id and c.environment_id = env);
    end if;
  end if;
  if ok and new.camera_stop_id is not null then
    ok := exists (select 1 from public.camera_stops where id = new.camera_stop_id and environment_id = env);
  end if;
  if not ok then raise exception 'reference belongs to a different showroom' using errcode = '23514'; end if;
  return new;
end $$;
create trigger same_env before insert or update on public.placements
  for each row execute function public.check_same_environment();
create trigger same_env before insert or update on public.tour_steps
  for each row execute function public.check_same_environment();
