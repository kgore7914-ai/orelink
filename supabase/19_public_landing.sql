-- =====================================================================
-- OreLink database, part 19: what the public landing page may read
--
-- The landing page (for people who are not signed in) shows the live
-- metal prices, the latest news and the next event. Until now only
-- signed-in members could read them. This lets visitors READ them too.
-- Nobody outside the OreLink team can add, change or delete anything.
--
-- Run once in the Supabase SQL Editor. Running it again is safe.
-- =====================================================================

-- Visitors had no access to these tables at all (part 2 gives signed-out
-- visitors nothing), which is why the browser showed "401 Unauthorized".
grant select on public.quotes to anon;
grant select on public.feed to anon;

drop policy if exists "visitors read prices" on public.quotes;
create policy "visitors read prices" on public.quotes for select to anon using (true);

drop policy if exists "visitors read news and events" on public.feed;
create policy "visitors read news and events" on public.feed for select to anon
  using (type in ('news', 'event', 'price'));
