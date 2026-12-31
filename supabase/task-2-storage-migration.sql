insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-media', 'portfolio-media', true, 5242880,
        array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "portfolio-media admin select" on storage.objects;
drop policy if exists "portfolio-media admin insert" on storage.objects;
drop policy if exists "portfolio-media admin delete" on storage.objects;

create policy "portfolio-media admin select" on storage.objects
  for select to authenticated
  using (bucket_id = 'portfolio-media' and (select public.is_admin()));
create policy "portfolio-media admin insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'portfolio-media' and (select public.is_admin()));
create policy "portfolio-media admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'portfolio-media' and (select public.is_admin()));
