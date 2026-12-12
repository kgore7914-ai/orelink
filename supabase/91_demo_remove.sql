-- =====================================================================
-- OreLink database, part 91: REMOVE ALL DEMO DATA
-- Deletes the 12 demo accounts (@orelink-demo.test) and everything they
-- made: listings, deals, messages, ratings, reports, notices, news and
-- events they posted, plus the 3 demo labs.
-- Run in Supabase: SQL Editor -> New query -> paste -> Run.
--
-- Photos: Supabase does not allow deleting stored files from SQL. After
-- running this, open Storage -> media and Storage -> kyc and delete the
-- folders named after the demo account ids (listed in 90_demo_accounts.sql).
-- =====================================================================
do $$
declare ids uuid[];
begin
  select array_agg(id) into ids from auth.users where email like '%@orelink-demo.test';
  if ids is null then raise notice 'No demo accounts found.'; return; end if;

  -- Keep real members' records if the demo admin reviewed them.
  update public.verifications set verified_by = null where verified_by = any(ids);
  update public.suspensions set suspended_by = null where suspended_by = any(ids);
  update public.kyc_docs set reviewed_by = null where reviewed_by = any(ids);

  delete from public.feed where created_by = any(ids);
  delete from public.threads where owner = any(ids) or other = any(ids);
  delete from auth.users where id = any(ids);   -- cascades to profiles, listings, ratings, notices, ...
  delete from public.labs where name in ('Demo Assay Lab Harare', 'Demo Minerals Lab Kwekwe', 'Demo Metallurgy Lab Bulawayo');
  raise notice 'Removed % demo accounts.', array_length(ids, 1);
end $$;
