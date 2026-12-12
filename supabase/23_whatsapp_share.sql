-- =====================================================================
-- OreLink database, part 23: publishing to the WhatsApp channel
--
-- 1. Remembers when a news story or listing was sent to the OreLink
--    WhatsApp channel (wa_sent_at), so nothing goes out twice by accident.
-- 2. mark_wa_sent(): admins only, marks a post as sent (or not sent).
-- 3. share_lookup(): the short links orelink.co.zw/r/CODE (listings) and
--    /n/CODE (news) find their post with it. It returns only what a public
--    post shows: never names, phone numbers or exact locations.
--
-- Run this whole file once in the Supabase SQL Editor. Running it again is safe.
-- =====================================================================

alter table public.feed      add column if not exists wa_sent_at timestamptz;
alter table public.listings  add column if not exists wa_sent_at timestamptz;
alter table public.equipment add column if not exists wa_sent_at timestamptz;
alter table public.services  add column if not exists wa_sent_at timestamptz;

create or replace function public.mark_wa_sent(p_col text, p_id uuid, p_sent boolean default true)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare t timestamptz := case when p_sent then now() else null end;
begin
  if not public.is_admin() then raise exception 'Only the OreLink team can do this'; end if;
  if p_col = 'feed' then update public.feed set wa_sent_at = t where id = p_id;
  elsif p_col = 'listings' then update public.listings set wa_sent_at = t where id = p_id;
  elsif p_col = 'equipment' then update public.equipment set wa_sent_at = t where id = p_id;
  elsif p_col = 'services' then update public.services set wa_sent_at = t where id = p_id;
  else raise exception 'Unknown kind %', p_col; end if;
  return t;
end $$;
revoke all on function public.mark_wa_sent(text, uuid, boolean) from public, anon;
grant execute on function public.mark_wa_sent(text, uuid, boolean) to authenticated;

-- A short code is the first 8 letters/numbers of the post's id.
create or replace function public.share_lookup(code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c text := lower(regexp_replace(coalesce(code, ''), '[^0-9a-fA-F]', '', 'g')); r jsonb;
begin
  if length(c) < 6 then return null; end if;
  select jsonb_build_object('col', 'listings', 'id', l.id, 'kind', l.kind, 'fuel', l.fuel, 'mineral', l.mineral, 'title', l.title,
      'qty', l.qty, 'unit', l.unit, 'grade', l.grade, 'district', l.district, 'price', l.price, 'img_path', l.img_path, 'assay', l.assay,
      'verified', exists (select 1 from public.verifications v where v.user_id = l.user_id))
    into r from public.listings l where replace(l.id::text, '-', '') like c || '%' and not l.sold limit 1;
  if r is not null then return r; end if;
  select jsonb_build_object('col', 'equipment', 'id', e.id, 'title', e.title, 'cat', e.cat, 'mine', e.mine, 'cond', e.cond,
      'district', e.district, 'price', e.price, 'img_path', e.img_path,
      'verified', exists (select 1 from public.verifications v where v.user_id = e.user_id))
    into r from public.equipment e where replace(e.id::text, '-', '') like c || '%' and not e.sold limit 1;
  if r is not null then return r; end if;
  select jsonb_build_object('col', 'services', 'id', s.id, 'title', s.title, 'cat', s.cat, 'sub', s.sub,
      'district', s.district, 'price', s.price, 'img_path', s.img_path,
      'verified', exists (select 1 from public.verifications v where v.user_id = s.user_id))
    into r from public.services s where replace(s.id::text, '-', '') like c || '%' and not s.sold limit 1;
  if r is not null then return r; end if;
  select jsonb_build_object('col', 'feed', 'id', f.id, 'title', f.title, 'label', f.label, 'kicker', f.kicker,
      'summary', coalesce(f.summary, left(f.body, 220)), 'img_path', f.img_path)
    into r from public.feed f where f.type = 'news' and replace(f.id::text, '-', '') like c || '%' limit 1;
  return r;
end $$;
grant execute on function public.share_lookup(text) to anon, authenticated;
