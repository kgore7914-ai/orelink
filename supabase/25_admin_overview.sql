-- =====================================================================
-- OreLink database, part 25: admin overview numbers
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Needs part 23 (WhatsApp publishing) to have been run first.
--
-- One function, admin_overview(days), returns everything the Admin ›
-- Overview page shows: the four stat cards, the growth chart, the
-- verification gauge, today's tasks, listings by market and the latest
-- activity. Only OreLink admins can call it.
-- =====================================================================

create or replace function public.admin_overview(p_days int default 30)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  d int := greatest(1, least(coalesce(p_days, 30), 366));
  t0 timestamptz := now() - make_interval(days => d);
  tp timestamptz := now() - make_interval(days => d * 2);
  live_since timestamptz := now() - interval '30 days';
  monthly boolean := d > 31;
  r jsonb;
begin
  if not public.is_admin() then raise exception 'Only the OreLink team can see this.'; end if;

  with
  live as (
    select 'min'::text mk, id, user_id, created_at, wa_sent_at from listings where not sold and created_at > live_since and not fuel and kind <> 'demand'
    union all select 'req', id, user_id, created_at, wa_sent_at from listings where not sold and created_at > live_since and kind = 'demand'
    union all select 'fuel', id, user_id, created_at, wa_sent_at from listings where not sold and created_at > live_since and fuel and kind <> 'demand'
    union all select case when mine then 'mine' else 'eq' end, id, user_id, created_at, wa_sent_at from equipment where not sold and created_at > live_since
    union all select 'svc', id, user_id, created_at, wa_sent_at from services where not sold and created_at > live_since
  ),
  allitems as (
    select created_at from listings union all select created_at from equipment union all select created_at from services
  ),
  buckets as (
    select b,
      case when monthly then to_char(b, 'Mon') else to_char(b, 'DD Mon') end as label,
      case when monthly then b + interval '1 month' else b + interval '1 day' end as b2
    from generate_series(
      case when monthly then date_trunc('month', now()) - interval '11 months' else date_trunc('day', now()) - make_interval(days => d - 1) end,
      case when monthly then date_trunc('month', now()) else date_trunc('day', now()) end,
      case when monthly then interval '1 month' else interval '1 day' end) b
  ),
  pend as (
    select k.user_id, k.submitted_at from kyc k
    where k.submitted and not exists (select 1 from verifications v where v.user_id = k.user_id)
  ),
  act as (
    (select p.paid_at at_, p.user_id uid, 'Paid verification' what, 'gold' tone, '$' || trim(to_char(p.amount, 'FM999999990.##')) tag
       from payments p where p.paid and p.paid_at is not null order by p.paid_at desc limit 6)
    union all
    (select x.created_at, x.user_id, 'Listed ' || coalesce(nullif(x.title, ''), x.mineral), 'ok', 'Live' from listings x order by x.created_at desc limit 6)
    union all
    (select x.created_at, x.user_id, 'Listed ' || x.title, 'ok', 'Live' from equipment x order by x.created_at desc limit 6)
    union all
    (select x.created_at, x.user_id, 'Listed ' || x.title, 'ok', 'Live' from services x order by x.created_at desc limit 6)
    union all
    (select k.submitted_at, k.user_id, 'Sent documents', 'wait', 'To check' from pend k order by k.submitted_at desc limit 6)
    union all
    (select v.verified_at, v.user_id, 'Was verified', 'ok', 'Verified' from verifications v order by v.verified_at desc limit 6)
    union all
    (select x.created_at, x.against, 'Was reported', 'bad', 'Report' from reports x order by x.created_at desc limit 6)
    union all
    (select t.updated_at, t.owner, 'Deal completed: ' || coalesce(t.title, 'deal'), 'ok', 'Done' from threads t where t.deal->>'st' = 'done' order by t.updated_at desc limit 6)
  )
  select jsonb_build_object(
    'days', d,
    'members', jsonb_build_object(
      'total', (select count(*) from profiles),
      'verified', (select count(*) from verifications),
      'cur', (select count(*) from profiles where created_at > t0),
      'prev', (select count(*) from profiles where created_at > tp and created_at <= t0)),
    'fees', jsonb_build_object(
      'cur', (select coalesce(sum(amount), 0) from payments where paid and purpose like 'registration%' and coalesce(paid_at, created_at) > t0),
      'prev', (select coalesce(sum(amount), 0) from payments where paid and purpose like 'registration%' and coalesce(paid_at, created_at) > tp and coalesce(paid_at, created_at) <= t0),
      'all', (select coalesce(sum(amount), 0) from payments where paid and purpose like 'registration%')),
    'listings', jsonb_build_object(
      'live', (select count(*) from live),
      'on_wa', (select count(*) from live where wa_sent_at is not null),
      'cur', (select count(*) from allitems where created_at > t0),
      'prev', (select count(*) from allitems where created_at > tp and created_at <= t0)),
    'deals', jsonb_build_object(
      'open', (select count(*) from threads where deal->>'st' in ('accepted', 'active')),
      'assay', (select count(*) from threads where deal->>'st' = 'active' and coalesce(desk->>'step', '') in ('', 'signed', 'assay')),
      'on_us', (select count(*) from threads where deal->>'st' = 'active' and coalesce(desk->>'step', '') <> 'closed'),
      'done', (select count(*) from threads where deal->>'st' = 'done' and updated_at > t0),
      'done_prev', (select count(*) from threads where deal->>'st' = 'done' and updated_at > tp and updated_at <= t0)),
    'verify', jsonb_build_object(
      'approved', (select count(*) from verifications where verified_at > t0),
      'declined', (select count(distinct kd.user_id) from kyc_docs kd where kd.status = 'rej' and kd.reviewed_at > t0
                     and not exists (select 1 from verifications v where v.user_id = kd.user_id)),
      'waiting', (select count(*) from pend),
      'oldest', (select min(submitted_at) from pend)),
    'reports', (select count(*) from reports),
    'not_on_wa', (select count(*) from feed where type in ('news', 'event') and wa_sent_at is null and created_at > now() - interval '7 days')
                 + (select count(*) from live where wa_sent_at is null and created_at > now() - interval '7 days'),
    'prices_at', (select max(updated_at) from quotes where kind = 'local'),
    'market', (select coalesce(jsonb_object_agg(mk, n), '{}'::jsonb) from (select mk, count(*) n from live group by mk) m),
    'series', (select coalesce(jsonb_agg(jsonb_build_object('label', label,
                  'members', (select count(*) from profiles p where p.created_at >= b and p.created_at < b2),
                  'listings', (select count(*) from allitems a where a.created_at >= b and a.created_at < b2)) order by b), '[]'::jsonb)
               from buckets),
    'activity', (select coalesce(jsonb_agg(jsonb_build_object('at', a.at_, 'name', coalesce(p.name, 'Member'), 'what', a.what, 'tone', a.tone, 'tag', a.tag) order by a.at_ desc), '[]'::jsonb)
                 from (select * from act where at_ is not null order by at_ desc limit 8) a left join profiles p on p.id = a.uid)
  ) into r;
  return r;
end $$;

revoke all on function public.admin_overview(int) from public, anon;
grant execute on function public.admin_overview(int) to authenticated;

-- Check: select public.admin_overview(30);  (as an admin; in the SQL Editor it runs as the owner, so it is refused)
