-- =====================================================================
-- OreLink database, part 8: the Prices page
--   * local Zimbabwe prices and exchange rates (set by the OreLink team)
--   * a daily price history for the charts
--   * each member's watchlist
--   * price alerts that arrive in Notifications
--   * OreLink deal prices: averages from closed deals, never names
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Run it after parts 1 to 7.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Prices: international or local, with their own unit
-- ---------------------------------------------------------------------
alter table public.quotes
  add column if not exists kind text not null default 'intl',
  add column if not exists unit text,
  add column if not exists sort int not null default 100;
alter table public.quotes drop constraint if exists quotes_kind_check;
alter table public.quotes add constraint quotes_kind_check check (kind in ('intl', 'local'));

-- ---------------------------------------------------------------------
-- 2. One price per day for each symbol, kept automatically
-- ---------------------------------------------------------------------
create table if not exists public.quote_history (
  sym text not null,
  day date not null,
  price numeric not null,
  primary key (sym, day)
);
alter table public.quote_history enable row level security;
drop policy if exists "everyone reads price history" on public.quote_history;
create policy "everyone reads price history" on public.quote_history for select to authenticated using (true);
drop policy if exists "admins fix price history" on public.quote_history;
create policy "admins fix price history" on public.quote_history for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.quote_history to authenticated;

-- ---------------------------------------------------------------------
-- 3. Watchlist: the minerals a member stars
-- ---------------------------------------------------------------------
create table if not exists public.watchlist (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  sym text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, sym)
);
alter table public.watchlist enable row level security;
drop policy if exists "your watchlist" on public.watchlist;
create policy "your watchlist" on public.watchlist for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, delete on public.watchlist to authenticated;

-- ---------------------------------------------------------------------
-- 4. Price alerts. An alert fires once, then switches itself off.
-- ---------------------------------------------------------------------
create table if not exists public.price_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  sym text not null,
  name text,
  dir text not null check (dir in ('above', 'below')),
  price numeric not null check (price > 0),
  active boolean not null default true,
  fired_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists price_alerts_sym on public.price_alerts (sym) where active;
alter table public.price_alerts enable row level security;
drop policy if exists "your price alerts" on public.price_alerts;
create policy "your price alerts" on public.price_alerts for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.price_alerts to authenticated;

-- No more than 20 alerts each.
create or replace function public.alert_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.price_alerts where user_id = new.user_id) >= 20 then
    raise exception 'You can have up to 20 price alerts. Delete one first.';
  end if;
  return new;
end $$;
drop trigger if exists alert_limit on public.price_alerts;
create trigger alert_limit before insert on public.price_alerts for each row execute function public.alert_limit();

-- ---------------------------------------------------------------------
-- 5. When a price is saved: keep today's value and fire alerts
-- ---------------------------------------------------------------------
create or replace function public.quote_saved() returns trigger
language plpgsql security definer set search_path = public as $$
declare a record; nm text := coalesce(nullif(split_part(new.name, ',', 1), ''), new.sym);
begin
  insert into public.quote_history (sym, day, price) values (new.sym, current_date, new.price)
  on conflict (sym, day) do update set price = excluded.price;

  if tg_op = 'UPDATE' and old.price is distinct from new.price then
    for a in
      select * from public.price_alerts
      where sym = new.sym and active
        and ((dir = 'above' and new.price >= price and old.price < price)
          or (dir = 'below' and new.price <= price and old.price > price))
    loop
      update public.price_alerts set active = false, fired_at = now() where id = a.id;
      perform public.notify(a.user_id, null,
        'Price alert: ' || nm || ' is ' || a.dir || ' ' || public.fmtn(a.price),
        nm || ' is now ' || public.fmtn(new.price) || coalesce(' ' || nullif(new.unit, ''), '') || '. This alert is now off. Set a new one on the Prices page.',
        jsonb_build_object('type', 'price_alert', 'sym', new.sym));
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists quote_saved on public.quotes;
create trigger quote_saved after insert or update on public.quotes for each row execute function public.quote_saved();

-- ---------------------------------------------------------------------
-- 6. OreLink deal prices. Only averages, only where an area has at
--    least 2 closed deals for the same mineral, so no deal can be traced.
-- ---------------------------------------------------------------------
create or replace function public.deal_prices(days int default 30)
returns table (mineral text, district text, unit text, grades text, deals int,
               avg_price numeric, low numeric, high numeric, prev_avg numeric)
language sql stable security definer set search_path = public as $$
  with d as (
    select initcap(trim(l.mineral)) as mineral, coalesce(nullif(trim(l.district), ''), 'Other') as district,
           t.deal->>'unit' as unit, (t.deal->>'pn')::numeric as pn, nullif(trim(l.grade), '') as grade,
           (t.deal->>'done_at')::timestamptz as done_at
    from public.threads t
    join public.listings l on t.item_type = 'listings' and l.id = t.item_id
    where t.deal->>'st' = 'done' and t.deal ? 'pn' and t.deal ? 'done_at'
  ),
  cur as (select * from d where done_at > now() - make_interval(days => greatest(days, 1))),
  prev as (
    select d.mineral, d.district, d.unit, avg(d.pn) as a from d
    where done_at <= now() - make_interval(days => greatest(days, 1))
      and done_at > now() - make_interval(days => 2 * greatest(days, 1))
    group by 1, 2, 3 having count(*) >= 2
  )
  select c.mineral, c.district, c.unit, left(string_agg(distinct c.grade, ', '), 40), count(*)::int,
         round(avg(c.pn), 2), min(c.pn), max(c.pn), round(p.a, 2)
  from cur c left join prev p on p.mineral = c.mineral and p.district = c.district and p.unit = c.unit
  group by c.mineral, c.district, c.unit, p.a
  having count(*) >= 2
  order by count(*) desc, c.mineral
$$;
revoke all on function public.deal_prices(int) from public, anon;
grant execute on function public.deal_prices(int) to authenticated;

-- Price changes appear without reloading the page.
do $$ begin
  alter publication supabase_realtime add table public.quotes;
exception when others then null; end $$;
