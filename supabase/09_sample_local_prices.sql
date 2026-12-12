-- =====================================================================
-- OreLink database, part 9: sample local prices
--   Five starting prices for "Local prices · Zimbabwe" on the Prices page.
--   They are SAMPLES (marked sample = true, and the page says so).
--   Change each one to the real figure from the admin form on the
--   Prices page (or the Edit button on its card). Once you save it,
--   it stops being a sample.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Run it after part 8. Running it again never overwrites a price
-- you have already changed.
-- =====================================================================
insert into public.quotes (sym, kind, name, unit, price, pct, chg, sort, sample, updated_at) values
  ('ZW-GOLD',    'local', 'Gold, licensed buying price', 'USD / gram',    75.50, 0, 0, 1, true, now()),
  ('ZW-CHROME',  'local', 'Chrome concentrate',          'USD / tonne',  175.00, 0, 0, 2, true, now()),
  ('ZW-LITHIUM', 'local', 'Lithium ore',                 'USD / tonne',  410.00, 0, 0, 3, true, now()),
  ('USDZIG',     'local', 'US dollar to ZiG',            'ZiG per USD 1', 26.80, 0, 0, 4, true, now()),
  ('USDZAR',     'local', 'US dollar to Rand',           'ZAR per USD 1', 17.60, 0, 0, 5, true, now())
on conflict (sym) do nothing;

-- Sample numbers never go into the price history used for the charts.
delete from public.quote_history h using public.quotes q where q.sym = h.sym and q.sample;
