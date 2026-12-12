-- =====================================================================
-- OreLink database, part 25: phone and browser push notifications
--
-- 1. push_subs: each device where a member switched on "Alerts on this
--    phone" (Notifications page). Members only see and change their own.
-- 2. notices.push_sent_at: when a notice was pushed, so it never goes twice.
-- 3. Optional, once OreLink is online: every new notice (price alerts,
--    admin notices, deal steps) calls the site's /api/push/send straight
--    from the database, so pushes go out even when nobody has the app open.
--    It stays off until you save two secrets in Supabase Vault (below).
--    Without them, deal updates and admin notices are still pushed by the
--    app itself; only price alerts need this part.
--
-- Run once in the Supabase SQL Editor. Running it again is safe.
-- =====================================================================

create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null references public.profiles on delete cascade,
  p256dh text not null,
  auth text not null,
  agent text,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create index if not exists push_subs_user on public.push_subs (user_id);
alter table public.push_subs enable row level security;

drop policy if exists "see your devices" on public.push_subs;
create policy "see your devices" on public.push_subs for select to authenticated using (user_id = auth.uid());
drop policy if exists "add your device" on public.push_subs;
create policy "add your device" on public.push_subs for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "update your device" on public.push_subs;
-- A shared phone can move from one member to another, so the row may be taken over.
create policy "update your device" on public.push_subs for update to authenticated using (true) with check (user_id = auth.uid());
drop policy if exists "remove your device" on public.push_subs;
create policy "remove your device" on public.push_subs for delete to authenticated using (user_id = auth.uid());
grant select, insert, update, delete on public.push_subs to authenticated;

alter table public.notices add column if not exists push_sent_at timestamptz;

-- 3. Database -> site call for each new notice ------------------------
-- To switch it on (after the site is online), run once with your values:
--   select vault.create_secret('https://your-orelink-site.com', 'orelink_site_url');
--   select vault.create_secret('the same PUSH_HOOK_SECRET as in .env.local', 'orelink_push_secret');
create extension if not exists pg_net;

create or replace function public.notice_push_hook()
returns trigger language plpgsql security definer set search_path = public as $$
declare site text; sec text;
begin
  begin
    select decrypted_secret into site from vault.decrypted_secrets where name = 'orelink_site_url' limit 1;
    select decrypted_secret into sec from vault.decrypted_secrets where name = 'orelink_push_secret' limit 1;
    if site is null or sec is null or site = '' or sec = '' then return new; end if;
    perform net.http_post(
      url := rtrim(site, '/') || '/api/push/send',
      body := jsonb_build_object('id', new.id),
      headers := jsonb_build_object('content-type', 'application/json', 'x-orelink-hook', sec)
    );
  exception when others then
    -- Never let a push problem stop the notice itself.
    null;
  end;
  return new;
end $$;
revoke all on function public.notice_push_hook() from public, anon, authenticated;

drop trigger if exists notices_push on public.notices;
create trigger notices_push after insert on public.notices
  for each row execute function public.notice_push_hook();

-- The bell's live count also listens for "marked read" changes.
alter table public.notices replica identity full;
