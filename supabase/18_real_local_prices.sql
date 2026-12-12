-- =====================================================================
-- OreLink database, part 18: real local prices and the new card details
--
-- 1. Adds three details to each price: a grade line, where the price
--    comes from, and a photo link (the admin form can change all three).
-- 2. Replaces the five sample local prices with real figures (30 Nov 2026):
--      Gold, licensed buying price  US$108.45 / g   Fidelity Gold Refinery, SG 90%+, 27 Nov 2026
--      Chrome concentrate           US$362.50 / t   SMM benchmark, 48-50% Cr shipped to China, 30 Sep 2026
--      Lithium concentrate          US$1,060 / t    SMM benchmark, spodumene 6% shipped to China, 27 Nov 2026
--      US dollar to ZiG             26.39           RBZ interbank average, 30 Nov 2026
--      US dollar to Rand            16.65           market rate (updated daily by part 17)
--    Chrome and lithium are export prices for ore delivered to China:
--    sellers in Zimbabwe get less at the mine. Update them from the admin
--    form when the team has local buyer prices.
--
-- Run once in the Supabase SQL Editor. It only replaces prices that are
-- still samples, so a price you already changed is kept.
-- =====================================================================

alter table public.quotes add column if not exists grade text;
alter table public.quotes add column if not exists src text;
alter table public.quotes add column if not exists img text;

with v(sym, name, unit, price, grade, src, img, sort, day) as (values
  ('ZW-GOLD',    'Gold, licensed buying price', 'USD / gram',    108.45, 'SG 90% and above',              'Fidelity Gold Refinery', '/prices/gold.jpg',    1, date '2026-11-27'),
  ('ZW-CHROME',  'Chrome concentrate',          'USD / tonne',   362.50, '48–50% Cr · shipped to China',  'SMM benchmark',          '/prices/chrome.jpg',  2, date '2026-09-30'),
  ('ZW-LITHIUM', 'Lithium concentrate',         'USD / tonne',  1060.00, 'Spodumene 6% · shipped to China', 'SMM benchmark',        '/prices/lithium.jpg', 3, date '2026-11-27'),
  ('USDZIG',     'US dollar to ZiG',            'ZiG per USD 1',  26.39, 'Official average rate',         'RBZ interbank',          '/prices/zig.jpg',     4, date '2026-11-30'),
  ('USDZAR',     'US dollar to Rand',           'ZAR per USD 1',  16.65, 'Market rate',                   'Market rate',            '/prices/rand.jpg',    5, date '2026-11-30')
)
insert into public.quotes (sym, kind, name, unit, price, pct, chg, sort, sample, source, grade, src, img, updated_at)
select sym, 'local', name, unit, price, 0, 0, sort, false, 'orelink', grade, src, img, day::timestamptz + interval '8 hours' from v
on conflict (sym) do update set
  name = excluded.name, unit = excluded.unit, price = excluded.price, pct = 0, chg = 0,
  sample = false, grade = excluded.grade, src = excluded.src, img = excluded.img, updated_at = excluded.updated_at
where public.quotes.sample;

-- Prices that were already real keep their figure but get the new details
update public.quotes q set
  grade = coalesce(q.grade, v.grade), src = coalesce(q.src, v.src), img = coalesce(q.img, v.img)
from (values
  ('ZW-GOLD', 'SG 90% and above', 'Fidelity Gold Refinery', '/prices/gold.jpg'),
  ('ZW-CHROME', '48–50% Cr · shipped to China', 'SMM benchmark', '/prices/chrome.jpg'),
  ('ZW-LITHIUM', 'Spodumene 6% · shipped to China', 'SMM benchmark', '/prices/lithium.jpg'),
  ('USDZIG', 'Official average rate', 'RBZ interbank', '/prices/zig.jpg'),
  ('USDZAR', 'Market rate', 'Market rate', '/prices/rand.jpg')
) as v(sym, grade, src, img)
where q.sym = v.sym;
