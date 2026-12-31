-- 0004: grants + Row Level Security. Supabase no longer auto-grants new tables.
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
  -- content tables: active admins only
  for t in select tablename from pg_tables where schemaname = 'public'
           and tablename not in ('admin_profiles','releases','publish_state','release_media') loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy admin_all on public.%I for all to authenticated
                    using ((select public.is_admin())) with check ((select public.is_admin()))', t);
  end loop;
end $$;

-- release history is read-only from the API; writes go through publish_site()/rollback_to()
grant select on public.releases, public.publish_state, public.release_media to authenticated;
create policy admin_read on public.releases for select to authenticated using ((select public.is_admin()));
create policy admin_read on public.publish_state for select to authenticated using ((select public.is_admin()));
create policy admin_read on public.release_media for select to authenticated using ((select public.is_admin()));

-- users see their own profile; only owners manage the team
grant select, insert, update, delete on public.admin_profiles to authenticated;
create policy read_self_or_owner on public.admin_profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_owner()));
create policy owner_insert on public.admin_profiles for insert to authenticated with check ((select public.is_owner()));
create policy owner_update on public.admin_profiles for update to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));
create policy owner_delete on public.admin_profiles for delete to authenticated using ((select public.is_owner()));

create function public.keep_one_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('keep_one_owner'));
  if old.role = 'owner' and old.is_active
     and not exists (select 1 from public.admin_profiles where role = 'owner' and is_active) then
    raise exception 'the last active owner cannot be removed';
  end if;
  return null;
end $$;
create trigger keep_one_owner after update or delete on public.admin_profiles
  for each row execute function public.keep_one_owner();

revoke execute on function public.keep_one_owner() from public, anon, authenticated;
grant execute on function public.is_admin(), public.is_owner(), public.build_snapshot(),
  public.publish_site(text), public.rollback_to(bigint), public.reorder(text, uuid[]), public.prune_releases(int) to authenticated;
grant execute on function public.get_published_site() to anon, authenticated;
