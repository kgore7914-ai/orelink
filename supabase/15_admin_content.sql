-- =====================================================================
-- OreLink database, part 15: Admin content tools
-- 1. Lets the OreLink team send a member a notice when it edits or
--    removes their listing (admins already may edit and remove listings,
--    news and events; see part 1 and part 7).
-- 2. Adds the first real news stories and events (skipped if a post with
--    the same title is already there, so running this twice is safe).
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- =====================================================================

-- 1. Notice to a member, sent by an admin ------------------------------
create or replace function public.admin_notice(u uuid, ttl text, b text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only the OreLink team can send this notice'; end if;
  perform public.notify(u, null, left(ttl, 120), left(b, 600), '{"from":"admin"}'::jsonb);
end $$;
revoke all on function public.admin_notice(uuid, text, text) from public, anon;
grant execute on function public.admin_notice(uuid, text, text) to authenticated;

-- 2. First real news and events ---------------------------------------
insert into public.feed (type, title, label, kicker, summary, body, source, source_url, created_at, created_by)
select v.type, v.title, v.label, v.kicker, v.summary, v.body, v.source, v.source_url, v.created_at::timestamptz, null
from (values
  ('news', 'How Mine lifts gold output 21% in October', 'GOLD', 'MIDLANDS',
   'Namib Minerals says How Mine produced 2,396 oz of gold in October, about 21% above its third-quarter monthly average.',
   E'Namib Minerals says its How Mine produced 2,396 ounces of gold in October 2026, about 21% more than its monthly average for the third quarter.\n\nThe company puts the rise down to more ore going through a bigger mill rather than richer ore, and expects costs to fall after power upgrades planned for early 2027. One strong month is not yet a trend.',
   'The Rio Times', 'https://www.riotimesonline.com/namib-minerals-how-mine-gold-output-21-percent/', '2026-11-17 09:00'),
  ('news', 'Government promises mining reforms as communities raise concerns', 'POLICY', 'SHURUGWI',
   'Residents of Shurugwi warn that unchecked digging is damaging their town, while the government promises reforms to how mining is run.',
   E'People living in Shurugwi say uncontrolled digging is harming their town and the land around it.\n\nThe government has promised reforms to how mining is run. Miners and buyers in the area should watch for new rules on permits and land use.',
   'AFP', 'https://www.modernghana.com/news/1543861/zimbabwe-promises-mining-reforms-as-communities.amp', '2026-11-12 08:00'),
  ('news', 'Local banks back Shamva Hill gold expansion with US$125m', 'GOLD', 'SHAMVA',
   'Mutapa Gold Resources has a US$125m loan from local banks to build the Shamva Hill open pit, aiming to lift output from 0.8 t to 2.4 t a year.',
   E'State-owned Mutapa Gold Resources has raised a US$125 million loan from a group of Zimbabwean banks, US$50 million more than it first set out to raise.\n\nThe money funds the Shamva Hill open-pit mine and more work at Jena Mine. The company expects Shamva''s gold output to rise from about 0.8 tonnes to 2.4 tonnes a year, and jobs at the mine to grow to about 1,800, including contractors.',
   'The Herald', 'https://www.heraldonline.co.zw/us125m-loan-boosts-shamva-gold-mine-jobs-by-80-percent/', '2026-07-24 09:00'),
  ('news', 'Second gold refinery licensed in Bulawayo', 'GOLD', 'BULAWAYO',
   'Zimbabwe has licensed a second gold refinery, due to be commissioned in Bulawayo, to help handle rising output.',
   E'Zimbabwe has licensed a second gold refinery, which is due to be commissioned in Bulawayo.\n\nToday all of the country''s gold is sold through the state-owned Fidelity Gold Refinery. Officials say a second refinery is needed as output keeps rising. Until the new refinery opens, sell gold only through Fidelity Gold Refinery or its authorised agents.',
   'Miningmx', 'https://miningmx.com/news/gold/2026-06-17-zimbabwe-licenses-second-gold-refinery-in-bulawayo', '2026-06-17 09:00')
) as v(type, title, label, kicker, summary, body, source, source_url, created_at)
where not exists (select 1 from public.feed f where f.title = v.title);

insert into public.feed (type, title, label, summary, body, event_date, event_time, place, source_url, created_by)
select v.type, v.title, v.label, v.summary, v.body, v.event_date::date, v.event_time, v.place, v.source_url, null
from (values
  ('event', 'Mining Indaba 2027', 'CONFERENCE',
   'Africa''s biggest mining investment conference, where governments, miners and investors meet.',
   E'The Investing in African Mining Indaba brings together governments, mining companies, investors and service providers from across Africa.\n\nZimbabwe''s Ministry of Mines usually leads a delegation. It is a good place to meet buyers, investors and equipment suppliers.',
   '2027-02-08', '8 to 11 February', 'CTICC, Cape Town', 'https://miningindaba.com/register-your-interest'),
  ('event', 'ZITF 2027', 'EXPO',
   'The Zimbabwe International Trade Fair, with mining and engineering exhibitors among the halls.',
   E'The Zimbabwe International Trade Fair is the country''s main trade show, held each year in Bulawayo.\n\nDates are from event listings and still to be confirmed by ZITF. Check with the organiser before you travel.',
   '2027-04-26', '26 April to 1 May (dates to confirm)', 'ZIEC, Bulawayo', 'https://zitf.co.zw/'),
  ('event', 'Mine Entra 2027', 'EXPO',
   'Zimbabwe''s mining, engineering and transport exhibition, run by ZITF with the Chamber of Mines.',
   E'Mine Entra is Zimbabwe''s mining, engineering and transport exhibition, organised by the ZITF Company with the Ministry of Mines and the Chamber of Mines.\n\nDates are from event listings and still to be confirmed by ZITF. Check with the organiser before you travel.',
   '2027-07-28', '28 to 30 July (dates to confirm)', 'ZIEC, Bulawayo', 'https://zitf.co.zw/exhibitions/mine-entra/')
) as v(type, title, label, summary, body, event_date, event_time, place, source_url)
where not exists (select 1 from public.feed f where f.title = v.title);
