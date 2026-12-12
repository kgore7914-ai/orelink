-- =====================================================================
-- OreLink database, part 16: live metal prices for the price tape
--
-- Every 4 hours the database asks MetalCharts (https://metalcharts.org)
-- for gold, silver, platinum, palladium, copper and nickel, and writes the
-- answer into the prices the app already shows (ticker, Home, Prices page).
-- 6 calls a day = about 180 a month, inside the free plan (200 a month).
-- Minerals with no free market feed (chrome, lithium, coal, tantalite and
-- local Zimbabwe prices) stay as OreLink team prices, set by an admin.
--
-- BEFORE running this file:
--   1. Make a free account at https://metalcharts.org and copy your API key
--      (it starts with mc_live_).
--   2. In Supabase: Database -> Extensions -> turn on "pg_cron" and "pg_net".
--   3. In Supabase SQL Editor run this ONE line with your own key
--      (it stores the key safely in the Vault, never in the app):
--        select vault.create_secret('mc_live_PASTE_YOUR_KEY', 'metalcharts_key');
-- THEN run this whole file once. Running it again is safe.
-- =====================================================================

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- Where a price comes from: 'metalcharts' (live feed) or 'orelink' (team)
alter table public.quotes add column if not exists source text not null default 'orelink';

-- Remembers each request so the result can be read a few minutes later
create table if not exists public.price_jobs (
  id bigint primary key,
  asked_at timestamptz not null default now(),
  applied boolean not null default false
);
alter table public.price_jobs enable row level security;  -- nobody reads this from the app

-- 1. Ask MetalCharts for the latest prices (the answer arrives in the background)
create or replace function public.price_fetch()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare k text; rid bigint;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'metalcharts_key' limit 1;
  if k is null then raise notice 'No metalcharts_key in the Vault yet'; return; end if;
  select net.http_get(
    url := 'https://api.metalcharts.org/v1/prices?symbols=XAU,XAG,XPT,XPD,HG,NI&currency=USD',
    headers := jsonb_build_object('Authorization', 'Bearer ' || k)
  ) into rid;
  insert into public.price_jobs (id) values (rid) on conflict do nothing;
  delete from public.price_jobs where asked_at < now() - interval '7 days';
end $$;

-- 2. Read the answer and update the prices
create or replace function public.price_apply()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare j record; body jsonb; q jsonb; m record; p numeric; c numeric; f numeric; u text;
begin
  for j in select pj.id from public.price_jobs pj where not pj.applied order by pj.asked_at loop
    select (r.content)::jsonb into body from net._http_response r where r.id = j.id and r.status_code = 200;
    if body is null then continue; end if;
    for m in select * from (values
      ('XAU', 'Gold', 1), ('XAG', 'Silver', 2), ('XPT', 'Platinum', 3),
      ('XPD', 'Palladium', 4), ('HG', 'Copper', 5), ('NI', 'Nickel', 6)
    ) as t(sym, nm, srt) loop
      q := body -> 'data' -> m.sym;
      if q is null or coalesce((q ->> 'price')::numeric, 0) <= 0 then continue; end if;
      u := lower(coalesce(q ->> 'unit', 'toz'));
      -- copper and nickel are traded by the tonne in Zimbabwe: convert pounds to tonnes
      f := case when u = 'lb' then 2204.62262 else 1 end;
      p := round((q ->> 'price')::numeric * f, 2);
      c := round(coalesce((q ->> 'change24h')::numeric, 0) * f, 2);
      insert into public.quotes (sym, kind, name, unit, price, pct, chg, sort, sample, source, updated_at)
      values (m.sym, 'intl', m.nm,
              case when u in ('toz', 'oz') then 'USD / troy ounce' when u in ('lb', 'mt', 't') then 'USD / tonne' else 'USD / ' || u end,
              p, round(coalesce((q ->> 'changePercent24h')::numeric, 0), 2), c, m.srt, false, 'metalcharts', now())
      on conflict (sym) do update set name = excluded.name, unit = excluded.unit, price = excluded.price,
        pct = excluded.pct, chg = excluded.chg, sort = excluded.sort, sample = false, source = 'metalcharts', updated_at = now();
      insert into public.quote_history (sym, day, price) values (m.sym, current_date, p)
      on conflict (sym, day) do update set price = excluded.price;
    end loop;
    -- once real prices arrive, the built-in sample prices are no longer shown
    delete from public.quotes where sample and kind = 'intl';
    update public.price_jobs set applied = true where id = j.id;
  end loop;
end $$;

revoke all on function public.price_fetch() from public, anon, authenticated;
revoke all on function public.price_apply() from public, anon, authenticated;

-- 3. The schedule: ask at 00:00, 04:00, 08:00 ... (UTC), read the answer 3 minutes later
select cron.unschedule(jobid) from cron.job where jobname in ('orelink-price-fetch', 'orelink-price-apply');
select cron.schedule('orelink-price-fetch', '0 */4 * * *', 'select public.price_fetch()');
select cron.schedule('orelink-price-apply', '3 */4 * * *', 'select public.price_apply()');

-- 4. Get the first prices now instead of waiting up to 4 hours
select public.price_fetch();
-- Wait about a minute, then run this line on its own to see them straight away:
--   select public.price_apply(); select sym, name, price, pct, unit, updated_at from public.quotes order by sort;
