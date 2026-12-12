-- =====================================================================
-- OreLink database, part 7: News and Events story cards
-- Adds the fields the new News and Events pages show on each card.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- =====================================================================

alter table public.feed
  add column if not exists label text,        -- gold tag on the card: GOLD, LITHIUM, EXPO, WORKSHOP...
  add column if not exists kicker text,       -- small gold line above the headline: MIDLANDS, POLICY...
  add column if not exists summary text,      -- one or two lines under the headline
  add column if not exists source text,       -- where the news came from, e.g. "OreLink team"
  add column if not exists source_url text,   -- link to the original story or notice
  add column if not exists event_time text;   -- e.g. "09:00 to 16:00"

-- Admins can correct a post after publishing it.
drop policy if exists "admins edit the feed" on public.feed;
create policy "admins edit the feed" on public.feed for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant update on public.feed to authenticated;
