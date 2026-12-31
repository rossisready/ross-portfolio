create or replace function public.is_admin()
returns boolean language sql stable set search_path = ''
as $$ select coalesce((select auth.uid()) = 'PASTE-ADMIN-UUID'::uuid, false) $$;

create table public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('youtube','instagram','facebook','tiktok','youtube_stats','instagram_stats','facebook_stats','tiktok_stats')),
  image_path text not null unique,
  caption text check (char_length(caption) <= 500),
  post_url text check (post_url ~* '^https://'),
  created_at timestamptz not null default now()
);
create index on public.portfolio_items (platform, created_at desc);

alter table public.portfolio_items enable row level security;
revoke all on public.portfolio_items from anon, authenticated;
grant select on public.portfolio_items to anon, authenticated;
grant insert, update, delete on public.portfolio_items to authenticated;

create policy "public read" on public.portfolio_items
  for select to anon, authenticated using (true);
create policy "admin insert" on public.portfolio_items
  for insert to authenticated with check ((select public.is_admin()));
create policy "admin update" on public.portfolio_items
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin delete" on public.portfolio_items
  for delete to authenticated using ((select public.is_admin()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-media', 'portfolio-media', true, 5242880,
        array['image/jpeg','image/png','image/webp']);

create policy "portfolio-media admin select" on storage.objects
  for select to authenticated
  using (bucket_id = 'portfolio-media' and (select public.is_admin()));
create policy "portfolio-media admin insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'portfolio-media' and (select public.is_admin()));
create policy "portfolio-media admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'portfolio-media' and (select public.is_admin()));
