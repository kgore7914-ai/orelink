-- =====================================================================
-- OreLink database, part 24: 2027 mining events (starter list)
--
-- Only events whose 2027 dates the organisers have announced, as of 2 Dec 2026:
--   Mining Indaba        8 to 11 February 2027, CTICC, Cape Town      (miningindaba.com)
--   ZITF                 26 April to 1 May 2027, ZIEC, Bulawayo        (confirmed by ZITF Company)
--   African Mining Week  5 to 7 October 2027, CTICC, Cape Town         (Energy Capital & Power)
--   Mine Entra           28 to 30 July 2027: only on listing sites so far, so it stays
--                        marked "dates to confirm" until ZITF announces it.
-- Not added yet (2027 dates not announced): Chamber of Mines Annual Mining Conference,
-- Zimbabwe Mining Week. Add them in Admin > Content > Events with "Add from a link".
--
-- Safe to run more than once: an event already in OreLink is never added twice.
-- =====================================================================

insert into public.feed (type, title, label, summary, body, event_date, event_time, place, source_url)
select v.* from (values
  ('event', 'Mining Indaba 2027', 'CONFERENCE',
   'Africa''s biggest mining investment conference.',
   'Investing in African Mining Indaba brings together mining companies, governments and investors in Cape Town.',
   date '2027-02-08', '8 to 11 February', 'CTICC, Cape Town', 'https://miningindaba.com'),
  ('event', 'ZITF 2027', 'EXPO',
   'Zimbabwe International Trade Fair, with mining and equipment exhibitors.',
   'The Zimbabwe International Trade Fair is the country''s main trade exhibition, held every year in Bulawayo.',
   date '2027-04-26', '26 April to 1 May', 'ZIEC, Bulawayo', 'https://zitf.co.zw'),
  ('event', 'Mine Entra 2027', 'EXPO',
   'Zimbabwe''s mining, engineering and transport expo.',
   'Mine Entra is run by ZITF Company with the Ministry of Mines and Mining Development and the Chamber of Mines of Zimbabwe. The 2027 dates are not yet confirmed by the organisers.',
   date '2027-07-28', '28 to 30 July (dates to confirm)', 'ZIEC, Bulawayo', 'https://zitf.co.zw/exhibitions/mine-entra/'),
  ('event', 'African Mining Week 2027', 'CONFERENCE',
   'Mining investment conference in Cape Town, focused on beneficiation.',
   'African Mining Week connects African governments, mining companies, investors and technology providers, with a focus on mineral beneficiation.',
   date '2027-10-05', '5 to 7 October', 'CTICC, Cape Town', 'https://african-miningweek.com')
) as v(type, title, label, summary, body, event_date, event_time, place, source_url)
where not exists (select 1 from public.feed f where f.type = 'event' and lower(f.title) = lower(v.title));

-- ZITF 2027 is now confirmed by the organisers: remove "dates to confirm" if it was added before.
update public.feed set event_time = '26 April to 1 May'
where type = 'event' and title = 'ZITF 2027' and event_time ilike '%confirm%';
