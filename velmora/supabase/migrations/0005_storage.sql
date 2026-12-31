-- 0005: storage buckets and policies. SVG is deliberately not accepted.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
 ('media', 'media', true, 26214400,
  array['image/png','image/webp','image/jpeg','image/avif','image/x-icon','video/mp4','video/webm','model/gltf-binary','font/woff2']),
 ('originals', 'originals', false, 52428800,
  array['image/png','image/webp','image/jpeg','image/avif','video/mp4','video/webm','model/gltf-binary'])
on conflict (id) do nothing;

create policy admin_read_files on storage.objects for select to authenticated
  using (bucket_id in ('media','originals') and (select public.is_admin()));
create policy admin_add_files on storage.objects for insert to authenticated
  with check (bucket_id in ('media','originals') and (select public.is_admin()));
-- no update policy: files are immutable, "replace" uploads a new path
create policy admin_delete_files on storage.objects for delete to authenticated
  using (bucket_id in ('media','originals') and (select public.is_admin()));
