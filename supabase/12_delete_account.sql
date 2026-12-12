-- OreLink: members can delete their account (design "OreLink – Account")
--  * Closing is immediate: profile, listings, equipment and services are hidden,
--    open offers are withdrawn, and ID / selfie / business documents are removed.
--  * Signing in again within 30 days restores the account.
--  * After 30 days a nightly job removes the personal data for good. Records of
--    finished deals and payments stay, without the person's name
--    ("Former member"), for the period the law requires.
--  * Not allowed while a deal is in progress (agreed or running).
-- Run once in Supabase -> SQL Editor. For the nightly job, turn on the
-- pg_cron extension first: Database -> Extensions -> pg_cron.

alter table public.profiles add column if not exists closed_at timestamptz;

create table if not exists public.account_deletions (
  user_id uuid primary key references auth.users on delete cascade,
  reason text check (reason is null or char_length(reason) <= 300),
  requested_at timestamptz not null default now(),
  purged_at timestamptz
);
alter table public.account_deletions enable row level security;
drop policy if exists "see your own deletion" on public.account_deletions;
create policy "see your own deletion" on public.account_deletions
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- Hide the listings of closed accounts from everyone else.
drop policy if exists "hide closed accounts" on public.listings;
create policy "hide closed accounts" on public.listings as restrictive for select
  using (user_id = auth.uid() or public.is_admin()
         or not exists (select 1 from public.profiles p where p.id = user_id and p.closed_at is not null));
drop policy if exists "hide closed accounts" on public.equipment;
create policy "hide closed accounts" on public.equipment as restrictive for select
  using (user_id = auth.uid() or public.is_admin()
         or not exists (select 1 from public.profiles p where p.id = user_id and p.closed_at is not null));
drop policy if exists "hide closed accounts" on public.services;
create policy "hide closed accounts" on public.services as restrictive for select
  using (user_id = auth.uid() or public.is_admin()
         or not exists (select 1 from public.profiles p where p.id = user_id and p.closed_at is not null));

-- Close my account. Returns the date it will be deleted for good.
create or replace function public.request_account_deletion(why text default null)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Please sign in.'; end if;
  if exists (select 1 from public.threads
             where (owner = me or other = me) and coalesce(deal->>'st', '') in ('accepted', 'active')) then
    raise exception 'ACTIVE_DEALS';
  end if;
  insert into public.account_deletions (user_id, reason) values (me, left(nullif(trim(why), ''), 300))
    on conflict (user_id) do update set reason = excluded.reason, requested_at = now(), purged_at = null;
  update public.profiles set closed_at = now() where id = me;
  -- withdraw offers still waiting for an answer
  update public.threads set deal = deal || jsonb_build_object('st', 'declined', 'closed_account', now())
    where (owner = me or other = me) and coalesce(deal->>'st', '') = 'offer';
  -- identity documents go straight away (the app removes the files)
  delete from public.kyc_docs where user_id = me;
  return now() + interval '30 days';
end $$;
revoke all on function public.request_account_deletion(text) from public, anon;
grant execute on function public.request_account_deletion(text) to authenticated;

-- Signing in within 30 days restores the account.
create or replace function public.restore_my_account()
returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return false; end if;
  if not exists (select 1 from public.account_deletions where user_id = me and purged_at is null) then return false; end if;
  delete from public.account_deletions where user_id = me;
  update public.profiles set closed_at = null where id = me;
  return true;
end $$;
revoke all on function public.restore_my_account() from public, anon;
grant execute on function public.restore_my_account() to authenticated;

-- Nightly: remove personal data of accounts closed more than 30 days ago.
create or replace function public.purge_closed_accounts()
returns integer language plpgsql security definer set search_path = public, auth as $$
declare r record; n integer := 0;
begin
  for r in select user_id from public.account_deletions
           where purged_at is null and requested_at < now() - interval '30 days' loop
    delete from public.listings where user_id = r.user_id;
    delete from public.equipment where user_id = r.user_id;
    delete from public.services where user_id = r.user_id;
    delete from public.contacts where user_id = r.user_id;
    delete from public.kyc_docs where user_id = r.user_id;
    delete from public.kyc where user_id = r.user_id;
    begin delete from public.watchlist where user_id = r.user_id; exception when undefined_table then null; end;
    begin delete from public.price_alerts where user_id = r.user_id; exception when undefined_table then null; end;
    update public.profiles set name = 'Former member', first_name = null, last_name = null, district = null, reason = null,
      closed_at = coalesce(closed_at, now()) where id = r.user_id;
    -- the login can never be used again; the email is freed up
    update auth.users set email = 'deleted+' || r.user_id || '@orelink.invalid', phone = null,
      encrypted_password = '', raw_user_meta_data = '{}'::jsonb, banned_until = 'infinity' where id = r.user_id;
    delete from auth.identities where user_id = r.user_id;
    delete from auth.sessions where user_id = r.user_id;
    update public.account_deletions set purged_at = now() where user_id = r.user_id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.purge_closed_accounts() from public, anon, authenticated;

-- Run it every night at 02:17 (needs pg_cron turned on).
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('orelink-purge-accounts', '17 2 * * *', 'select public.purge_closed_accounts()');
exception when others then
  raise notice 'Nightly clean-up not scheduled: turn on pg_cron (Database -> Extensions), then run this file again.';
end $$;
