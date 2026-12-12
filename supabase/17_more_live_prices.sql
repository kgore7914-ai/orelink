-- =====================================================================
-- OreLink database, part 17: more live prices
--
-- Adds to part 16 (run part 16 first):
--   1. More MetalCharts metals in the same 4-hourly request (no extra
--      requests, still about 180 a month): lithium, cobalt, aluminium,
--      zinc, lead, tin and steel.
--   2. US dollar to Rand and US dollar to ZiG, updated once a day from the
--      free open exchange-rate service (open.er-api.com, no key needed).
--      These are market (mid) rates, not the official Reserve Bank rate.
--      If the service has no ZiG rate, or the rate looks wrong, the ZiG
--      card is left alone and stays as the OreLink team set it.
--
-- Run this whole file once in the Supabase SQL Editor. Running it again
-- is safe. Nothing to paste: it uses the MetalCharts key already saved.
-- =====================================================================

alter table public.price_jobs add column if not exists what text not null default 'metals';

-- 1. Ask for the prices (metals every run, exchange rates once a day)
create or replace function public.price_fetch()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare k text; rid bigint;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'metalcharts_key' limit 1;
  if k is null then
    raise notice 'No metalcharts_key in the Vault yet';
  else
    select net.http_get(
      url := 'https://api.metalcharts.org/v1/prices?symbols=XAU,XAG,XPT,XPD,HG,NI,LC,CO,ALI,ZN,PB,SN,JBP&currency=USD',
      headers := jsonb_build_object('Authorization', 'Bearer ' || k)
    ) into rid;
    insert into public.price_jobs (id, what) values (rid, 'metals') on conflict do nothing;
  end if;
  -- exchange rates: the free service updates once a day, so ask once a day (the 04:00 UTC run, 06:00 in Zimbabwe)
  if extract(hour from now() at time zone 'utc') = 4
     or not exists (select 1 from public.quotes where sym in ('USDZAR', 'USDZIG') and source = 'fx') then
    select net.http_get(url := 'https://open.er-api.com/v6/latest/USD') into rid;
    insert into public.price_jobs (id, what) values (rid, 'fx') on conflict do nothing;
  end if;
  delete from public.price_jobs where asked_at < now() - interval '7 days';
end $$;

-- 2. Read the answers and update the prices
create or replace function public.price_apply()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare j record; body jsonb; q jsonb; m record; p numeric; c numeric; f numeric; u text; old numeric; got int;
begin
  for j in select pj.id, pj.what from public.price_jobs pj where not pj.applied order by pj.asked_at loop
    select (r.content)::jsonb into body from net._http_response r where r.id = j.id and r.status_code = 200;
    if body is null then continue; end if;

    if j.what = 'fx' then
      if body ->> 'result' = 'success' then
        for m in select * from (values
          ('USDZAR', 'ZAR', 'US dollar to Rand', 'ZAR per USD 1', 5, 5::numeric, 40::numeric),
          ('USDZIG', 'ZWG', 'US dollar to ZiG',  'ZiG per USD 1', 4, 10::numeric, 60::numeric)
        ) as t(sym, cur, nm, un, srt, lo, hi) loop
          p := round((body -> 'rates' ->> m.cur)::numeric, 2);
          -- skip a missing rate, or one far outside the normal range
          if p is null or p < m.lo or p > m.hi then continue; end if;
          select price into old from public.quotes where sym = m.sym;
          insert into public.quotes (sym, kind, name, unit, price, pct, chg, sort, sample, source, updated_at)
          values (m.sym, 'local', m.nm, m.un, p, 0, 0, m.srt, false, 'fx', now())
          on conflict (sym) do update set
            pct = case when public.quotes.price > 0 then round((excluded.price - public.quotes.price) / public.quotes.price * 100, 2) else 0 end,
            chg = round(excluded.price - public.quotes.price, 2),
            price = excluded.price, sample = false, source = 'fx', updated_at = now();
          insert into public.quote_history (sym, day, price) values (m.sym, current_date, p)
          on conflict (sym, day) do update set price = excluded.price;
        end loop;
      end if;
      update public.price_jobs set applied = true where id = j.id;
      continue;
    end if;

    got := 0;
    for m in select * from (values
      ('XAU', 'Gold', 1), ('XAG', 'Silver', 2), ('XPT', 'Platinum', 3),
      ('XPD', 'Palladium', 4), ('HG', 'Copper', 5), ('NI', 'Nickel', 6),
      ('LC', 'Lithium carbonate', 7), ('CO', 'Cobalt', 8), ('ALI', 'Aluminium', 9),
      ('ZN', 'Zinc', 10), ('PB', 'Lead', 11), ('SN', 'Tin', 12), ('JBP', 'Steel', 13)
    ) as t(sym, nm, srt) loop
      q := body -> 'data' -> m.sym;
      if q is null or coalesce((q ->> 'price')::numeric, 0) <= 0 then continue; end if;
      u := lower(coalesce(q ->> 'unit', 'toz'));
      -- base metals are traded by the tonne in Zimbabwe: convert pounds to tonnes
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
      got := got + 1;
    end loop;
    if got > 0 then delete from public.quotes where sample and kind = 'intl'; end if;
    update public.price_jobs set applied = true where id = j.id;
  end loop;
end $$;

revoke all on function public.price_fetch() from public, anon, authenticated;
revoke all on function public.price_apply() from public, anon, authenticated;

-- 3. Get the new prices now instead of waiting up to 4 hours
select public.price_fetch();
-- Wait about a minute, then run this line on its own to see them straight away:
--   select public.price_apply(); select sym, name, price, pct, unit, source, updated_at from public.quotes order by kind, sort;
