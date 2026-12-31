-- 0001: extensions, types, helpers, admins, media
create type public.admin_role as enum ('owner','editor');
create type public.media_kind as enum ('image','video','model','font');

create domain public.hex_color as text check (value ~ '^#[0-9a-fA-F]{6}$');
create domain public.slug as text check (value ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(value) <= 80);
-- relative paths, in-page anchors, http(s), mailto and tel only (blocks javascript: URLs)
create domain public.safe_url as text check (value ~* '^(/($|[^/\\])|#|https?://|mailto:|tel:)');

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

create table public.admin_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role public.admin_role not null default 'editor',
  display_name text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_profiles
                 where user_id = auth.uid() and is_active);
$$;

create function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_profiles
                 where user_id = auth.uid() and is_active and role = 'owner');
$$;

create table public.media_folders (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.media_folders(id) on delete restrict,
  name text not null check (length(name) between 1 and 80),
  created_at timestamptz not null default now()
);

create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  folder_id uuid references public.media_folders(id) on delete set null,
  kind public.media_kind not null,
  bucket text not null default 'media',
  path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  width int, height int, duration_ms int,
  has_alpha boolean,
  alt_text text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket, path)
);
