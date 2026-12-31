create table if not exists public.channel_stats (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('tiktok', 'facebook', 'instagram', 'youtube')),
  period_label text not null,
  followers bigint not null default 0 check (followers >= 0),
  views bigint not null default 0 check (views >= 0),
  engagement_count bigint not null default 0 check (engagement_count >= 0),
  extra_metrics jsonb not null default '{}'::jsonb,
  screenshot_url text,
  updated_at timestamptz not null default now()
);

create index if not exists channel_stats_platform_updated_idx
  on public.channel_stats (platform, updated_at desc);

alter table public.channel_stats enable row level security;
revoke all on public.channel_stats from anon, authenticated;
grant select on public.channel_stats to anon, authenticated;
grant insert, update, delete on public.channel_stats to authenticated;

drop policy if exists "channel stats public read" on public.channel_stats;
create policy "channel stats public read" on public.channel_stats
  for select to anon, authenticated using (true);

drop policy if exists "channel stats admin insert" on public.channel_stats;
create policy "channel stats admin insert" on public.channel_stats
  for insert to authenticated with check ((select public.is_admin()));

drop policy if exists "channel stats admin update" on public.channel_stats;
create policy "channel stats admin update" on public.channel_stats
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "channel stats admin delete" on public.channel_stats;
create policy "channel stats admin delete" on public.channel_stats
  for delete to authenticated using ((select public.is_admin()));
