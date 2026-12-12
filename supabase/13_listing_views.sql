-- OreLink: count listing views for the Analytics page.
-- One view per member, per listing, per day. Owners only ever see totals:
-- who viewed is never shown to anyone except OreLink admins.
-- Run once in Supabase -> SQL Editor.

create table if not exists public.listing_views (
  item_type text not null check (item_type in ('listings', 'equipment', 'services')),
  item_id uuid not null,
  owner uuid not null references public.profiles on delete cascade,
  viewer uuid not null references public.profiles on delete cascade,
  day date not null default current_date,
  primary key (item_type, item_id, viewer, day)
);
create index if not exists listing_views_owner_day on public.listing_views (owner, day);
alter table public.listing_views enable row level security;
drop policy if exists "admins see views" on public.listing_views;
create policy "admins see views" on public.listing_views for select to authenticated using (public.is_admin());

-- Called when someone opens a listing. Owners viewing their own listing don't count.
create or replace function public.record_view(t text, i uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); o uuid;
begin
  if me is null or t not in ('listings', 'equipment', 'services') then return; end if;
  execute format('select user_id from public.%I where id = $1', t) into o using i;
  if o is null or o = me then return; end if;
  insert into public.listing_views (item_type, item_id, owner, viewer) values (t, i, o, me)
    on conflict do nothing;
end $$;
revoke all on function public.record_view(text, uuid) from public, anon;
grant execute on function public.record_view(text, uuid) to authenticated;

-- My views per listing per day, for the last n days (totals only).
create or replace function public.my_listing_views(n integer default 30)
returns table (item_type text, item_id uuid, day date, views bigint)
language sql stable security definer set search_path = public as $$
  select v.item_type, v.item_id, v.day, count(*)
  from public.listing_views v
  where v.owner = auth.uid() and v.day > current_date - least(greatest(n, 1), 400)
  group by 1, 2, 3
$$;
revoke all on function public.my_listing_views(integer) from public, anon;
grant execute on function public.my_listing_views(integer) to authenticated;
