-- =====================================================================
-- OreLink database, part 6: managed deals
-- OreLink runs every deal. Buyers and sellers never chat freely or swap
-- numbers: they tap set questions and answers, make offers with + / -,
-- sign the OreLink agreement, and OreLink handles assay, payment,
-- transport and delivery, then both rate the deal.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- (If the RLS warning appears, choose "Run and enable RLS".)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. No more free typing, no more swapping numbers
-- ---------------------------------------------------------------------
alter table public.messages
  add column if not exists kind text not null default 'text',
  add column if not exists data jsonb not null default '{}'::jsonb;

-- Members can no longer type messages. Every line now comes from the functions below.
drop policy if exists "verified participants send" on public.messages;

-- Phone and email are for the member themselves and the OreLink team only.
create or replace function public.get_contact(u uuid)
returns table (phone text, email text) language sql stable security definer set search_path = public as $$
  select c.phone, c.email from public.contacts c
  where c.user_id = u and (u = auth.uid() or public.is_admin())
$$;

-- ---------------------------------------------------------------------
-- 2. In-app notifications (also sent on WhatsApp by OreLink's number)
-- ---------------------------------------------------------------------
create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  thread_id uuid references public.threads on delete cascade,
  title text not null,
  body text not null,
  data jsonb not null default '{}'::jsonb,
  read boolean not null default false,
  wa_sent_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.notices enable row level security;
create index if not exists notices_user on public.notices (user_id, created_at desc);
drop policy if exists "see your notices" on public.notices;
create policy "see your notices" on public.notices for select to authenticated using (user_id = auth.uid());
drop policy if exists "mark your notices read" on public.notices;
create policy "mark your notices read" on public.notices for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.notify(u uuid, t uuid, ttl text, b text, d jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.notices (user_id, thread_id, title, body, data) values (u, t, ttl, left(b, 600), coalesce(d, '{}'::jsonb))
$$;
revoke all on function public.notify(uuid, uuid, text, text, jsonb) from public, anon, authenticated;

-- A line in the deal room. kind: system, question, offer, assay.
create or replace function public.deal_line(t uuid, who uuid, k text, b text, d jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare mid uuid;
begin
  insert into public.messages (thread_id, sender, body, kind, data) values (t, who, left(b, 2000), k, coalesce(d, '{}'::jsonb))
  returning id into mid;
  return mid;
end $$;
revoke all on function public.deal_line(uuid, uuid, text, text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. The question library. Members can only ask these.
-- ---------------------------------------------------------------------
create table if not exists public.deal_questions (
  id text primary key,
  text text not null,
  kind text not null check (kind in ('yesno', 'choice', 'number', 'date')),
  options jsonb not null default '[]'::jsonb,
  asker text not null default 'any' check (asker in ('buyer', 'seller', 'any', 'orelink')),
  sort int not null default 100,
  active boolean not null default true
);
alter table public.deal_questions enable row level security;
drop policy if exists "everyone reads questions" on public.deal_questions;
create policy "everyone reads questions" on public.deal_questions for select to authenticated using (true);
drop policy if exists "admins manage questions" on public.deal_questions;
create policy "admins manage questions" on public.deal_questions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- For number questions, options holds the units to choose from.
insert into public.deal_questions (id, text, kind, options, asker, sort) values
  ('available',   'Is the full quantity still available?', 'yesno', '[]', 'buyer', 10),
  ('grade',       'What grade do you state?', 'number', '["%","g/t"]', 'buyer', 20),
  ('form',        'What form is it in?', 'choice', '["Ore","Concentrate","Lumps","Fines","Refined"]', 'buyer', 30),
  ('moisture',    'What is the moisture content?', 'choice', '["Under 5%","5 to 10%","Over 10%","Not tested"]', 'buyer', 40),
  ('assayed',     'Has it been tested by a lab?', 'choice', '["Yes, in the last 6 months","Yes, longer ago","No"]', 'buyer', 50),
  ('ready',       'When can it be loaded?', 'date', '[]', 'buyer', 60),
  ('access',      'Can a truck reach the site?', 'choice', '["Yes, any truck","Small trucks only","No"]', 'buyer', 70),
  ('licence',     'Do you hold a valid licence for this mineral?', 'yesno', '[]', 'buyer', 80),
  ('need',        'How much do you need?', 'number', '["t","kg","g"]', 'seller', 10),
  ('transport',   'How will it leave the site?', 'choice', '["Buyer collects","Seller delivers","OreLink arranges transport"]', 'seller', 20),
  ('buy_licence', 'Are you licensed to buy this mineral?', 'yesno', '[]', 'seller', 30),
  ('pay_ready',   'Can you pay into the OreLink holding account once the grade is confirmed?', 'yesno', '[]', 'seller', 40),
  ('when_need',   'By when do you need it?', 'date', '[]', 'seller', 50),
  ('receive',     'Will someone receive the load at the delivery site?', 'choice', '["Yes","No, hold it at the depot"]', 'orelink', 10),
  ('load_ready',  'Is the load ready for collection today?', 'yesno', '[]', 'orelink', 20),
  ('weigh_ok',    'Do you accept the weighbridge reading?', 'yesno', '[]', 'orelink', 30)
on conflict (id) do nothing;

-- Ask a question from the library. OreLink-only questions need an admin.
create or replace function public.ask_question(t uuid, q text, to_user uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  th public.threads; qq public.deal_questions; me uuid := auth.uid(); tgt uuid; adm boolean := public.is_admin(); mid uuid;
begin
  select * into th from public.threads where id = t;
  select * into qq from public.deal_questions where id = q and active;
  if th.id is null then raise exception 'Deal not found.'; end if;
  if qq.id is null then raise exception 'That question is not available.'; end if;
  if qq.asker = 'orelink' or to_user is not null then
    if not adm then raise exception 'Only the OreLink team can ask this.'; end if;
    tgt := coalesce(to_user, th.owner);
    if tgt <> th.owner and tgt <> th.other then raise exception 'That member is not in this deal.'; end if;
  else
    if th.owner <> me and th.other <> me then raise exception 'This deal is not yours.'; end if;
    if not public.is_verified(me) then raise exception 'Get verified to ask questions.'; end if;
    if public.thread_blocked(t) then raise exception 'You cannot ask questions in this deal.'; end if;
    if coalesce(th.deal->>'st', '') in ('done') then raise exception 'This deal is closed.'; end if;
    tgt := case when th.owner = me then th.other else th.owner end;
    if exists (select 1 from public.messages m where m.thread_id = t and m.kind = 'question'
               and m.data->>'q' = q and m.data->>'to' = tgt::text and m.data->>'answer' is null) then
      raise exception 'You already asked this. Wait for the answer.';
    end if;
  end if;
  mid := public.deal_line(t, me, 'question', E'❓ ' || qq.text,
    jsonb_build_object('q', qq.id, 'text', qq.text, 'type', qq.kind, 'options', qq.options,
                       'to', tgt, 'from', case when adm and (qq.asker = 'orelink' or to_user is not null) then 'orelink' else me::text end,
                       'answer', null));
  perform public.notify(tgt, t, case when adm and (qq.asker = 'orelink' or to_user is not null) then 'OreLink has a question' else 'New question on your deal' end,
    coalesce(th.title, 'Your deal') || ': ' || qq.text, jsonb_build_object('type', qq.kind, 'm', mid));
end $$;

-- Answer a question that was asked to you.
create or replace function public.answer_question(m uuid, ans text)
returns void language plpgsql security definer set search_path = public as $$
declare
  mm public.messages; th public.threads; me uuid := auth.uid(); a text := trim(coalesce(ans, '')); typ text; num text;
begin
  select * into mm from public.messages where id = m for update;
  if mm.id is null or mm.kind <> 'question' then raise exception 'Question not found.'; end if;
  if mm.data->>'to' <> me::text then raise exception 'This question was asked to someone else.'; end if;
  if mm.data->>'answer' is not null then raise exception 'Already answered.'; end if;
  typ := mm.data->>'type';
  if typ = 'yesno' then
    if a not in ('Yes', 'No') then raise exception 'Answer Yes or No.'; end if;
  elsif typ = 'choice' then
    if not (mm.data->'options') ? a then raise exception 'Pick one of the answers.'; end if;
  elsif typ = 'number' then
    num := split_part(a, ' ', 1);
    if num !~ '^[0-9]+(\.[0-9]+)?$' then raise exception 'Enter a number.'; end if;
    if jsonb_array_length(mm.data->'options') > 0 and not (mm.data->'options') ? split_part(a, ' ', 2) then
      raise exception 'Pick a unit.';
    end if;
  elsif typ = 'date' then
    if a !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Pick a date.'; end if;
  end if;
  update public.messages set data = data || jsonb_build_object('answer', left(a, 80), 'answered_at', now()) where id = m;
  select * into th from public.threads where id = mm.thread_id;
  update public.threads set last_body = left('Answer: ' || a, 140), last_sender = me, last_at = now(), updated_at = now() where id = th.id;
  if mm.data->>'from' <> 'orelink' then
    perform public.notify((mm.data->>'from')::uuid, th.id, 'Your question was answered',
      (mm.data->>'text') || ' ' || a);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 4. Offers with + / - (numbers, not free text)
-- Enquiry -> Offer -> Accepted -> both sign -> Active (OreLink runs it) -> Done
-- ---------------------------------------------------------------------
-- 12500 -> '12,500', 12.5 -> '12.5'
create or replace function public.fmtn(n numeric)
returns text language sql immutable as $$
  select case when n = trunc(n) then to_char(n, 'FM999,999,999,990')
              else rtrim(rtrim(to_char(n, 'FM999,999,999,990.000'), '0'), '.') end
$$;

drop function if exists public.deal_action(uuid, text, text, text, text);

create or replace function public.deal_action(t uuid, act text, pn numeric default null, qn numeric default null, unit text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  th public.threads; me uuid := auth.uid(); d jsonb; st text; line text; other_u uuid; u text := coalesce(nullif(trim(unit), ''), 't');
begin
  select * into th from public.threads where id = t for update;
  if th.id is null or (th.owner <> me and th.other <> me) then raise exception 'This deal is not yours.'; end if;
  if not public.is_verified(me) then raise exception 'Get verified to make offers.'; end if;
  if public.thread_blocked(t) then raise exception 'You cannot make offers in this deal.'; end if;
  other_u := case when th.owner = me then th.other else th.owner end;
  d := coalesce(th.deal, '{}'::jsonb);
  st := coalesce(d->>'st', '');

  if act = 'offer' then
    if pn is null or pn <= 0 then raise exception 'Set a price.'; end if;
    if qn is null or qn <= 0 then raise exception 'Set a quantity.'; end if;
    if u not in ('t', 'kg', 'g', 'unit', 'litre', 'job', 'month') then raise exception 'Unknown unit.'; end if;
    if st not in ('', 'declined') and not (st = 'offer' and d->>'by' <> me::text) then
      raise exception 'There is already an offer or an agreed deal here.';
    end if;
    d := jsonb_build_object('st', 'offer', 'by', me, 'pn', pn, 'qn', qn, 'unit', u,
           'price', 'USD ' || public.fmtn(pn) || ' / ' || u,
           'qty', public.fmtn(qn) || ' ' || u,
           'total', round(pn * qn, 2), 'ts', now());
    line := case when st = 'offer' then E'⇄ Counter-offer: ' else E'\U0001F4C4 Offer: ' end || (d->>'qty') || ' at ' || (d->>'price');
    perform public.notify(other_u, t, case when st = 'offer' then 'New counter-offer' else 'New offer' end,
      coalesce(th.title, 'Your deal') || ': ' || (d->>'qty') || ' at ' || (d->>'price'));
  elsif act = 'accept' then
    if st <> 'offer' or d->>'by' = me::text then raise exception 'Only the other side can accept this offer.'; end if;
    d := d || jsonb_build_object('st', 'accepted', 'accepted_at', now());
    line := E'✅ Offer accepted. Next: both sign the OreLink deal agreement.';
    perform public.notify(other_u, t, 'Offer accepted', coalesce(th.title, 'Your deal') || ': sign the OreLink deal agreement to start.');
    perform public.notify(me, t, 'Sign the agreement', coalesce(th.title, 'Your deal') || ': sign the OreLink deal agreement to start.');
  elsif act = 'decline' then
    if st <> 'offer' or d->>'by' = me::text then raise exception 'Only the other side can decline this offer.'; end if;
    d := d || jsonb_build_object('st', 'declined');
    line := 'Offer declined';
    perform public.notify(other_u, t, 'Offer declined', coalesce(th.title, 'Your deal') || ': you can make a new offer.');
  elsif act = 'cancel' then
    if not (st = 'accepted' or (st = 'offer' and d->>'by' = me::text)) then raise exception 'Nothing to cancel.'; end if;
    delete from public.deal_signatures where thread_id = t;
    d := d || jsonb_build_object('st', 'declined');
    line := 'Offer withdrawn or deal cancelled before signing';
    perform public.notify(other_u, t, 'Deal cancelled', coalesce(th.title, 'Your deal') || ': the offer was withdrawn or cancelled.');
  else
    raise exception 'Unknown action';
  end if;

  update public.threads set deal = d, updated_at = now() where id = t;
  perform public.deal_line(t, me, 'offer', line, d);
end $$;

-- ---------------------------------------------------------------------
-- 5. The OreLink deal agreement: both sign with a finger
-- ---------------------------------------------------------------------
create table if not exists public.deal_signatures (
  thread_id uuid not null references public.threads on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  role text not null check (role in ('buyer', 'seller')),
  signed_name text not null check (char_length(signed_name) between 2 and 120),
  signature text not null,
  terms jsonb not null,
  version text not null,
  signed_at timestamptz not null default now(),
  primary key (thread_id, user_id)
);
alter table public.deal_signatures enable row level security;
drop policy if exists "deal parties see signatures" on public.deal_signatures;
create policy "deal parties see signatures" on public.deal_signatures for select to authenticated
  using (public.in_thread(thread_id) or public.is_admin());

-- Who is the buyer? On a supply listing the person who enquired; on a buyer request, the owner.
create or replace function public.deal_buyer(t uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select case when th.item_type = 'listings' and exists (select 1 from public.listings l where l.id = th.item_id and l.kind = 'demand')
              then th.owner else th.other end
  from public.threads th where th.id = t
$$;

create or replace function public.sign_deal(t uuid, nm text, sig text, ver text)
returns void language plpgsql security definer set search_path = public as $$
declare
  th public.threads; me uuid := auth.uid(); n int; d jsonb;
begin
  select * into th from public.threads where id = t for update;
  if th.id is null or (th.owner <> me and th.other <> me) then raise exception 'This deal is not yours.'; end if;
  if coalesce(th.deal->>'st', '') <> 'accepted' then raise exception 'There is no agreed offer to sign.'; end if;
  if coalesce(trim(nm), '') = '' or char_length(trim(nm)) < 2 then raise exception 'Type your full name.'; end if;
  if sig is null or left(sig, 22) <> 'data:image/png;base64,' or char_length(sig) > 300000 or char_length(sig) < 200 then
    raise exception 'Sign in the box first.';
  end if;
  insert into public.deal_signatures (thread_id, user_id, role, signed_name, signature, terms, version)
  values (t, me, case when public.deal_buyer(t) = me then 'buyer' else 'seller' end, trim(nm), sig, th.deal, coalesce(ver, 'v1'))
  on conflict (thread_id, user_id) do nothing;
  perform public.deal_line(t, me, 'system', E'✍️ ' || case when public.deal_buyer(t) = me then 'Buyer' else 'Seller' end || ' signed the agreement');

  select count(*) into n from public.deal_signatures where thread_id = t;
  if n >= 2 then
    d := th.deal || jsonb_build_object('st', 'active', 'active_at', now());
    update public.threads set deal = d,
      desk = jsonb_build_object('step', 'assay', 'steps', jsonb_build_object('signed', jsonb_build_object('at', now(), 'note', 'Both parties signed'))),
      updated_at = now()
    where id = t;
    perform public.deal_line(t, me, 'system', E'\U0001F91D Both signed. OreLink is now running this deal. Next: the grade is confirmed by a lab.');
    perform public.notify(th.owner, t, 'Deal started', coalesce(th.title, 'Your deal') || ': both signed. OreLink is now running the deal.');
    perform public.notify(th.other, t, 'Deal started', coalesce(th.title, 'Your deal') || ': both signed. OreLink is now running the deal.');
  else
    perform public.notify(case when th.owner = me then th.other else th.owner end, t, 'Your turn to sign',
      coalesce(th.title, 'Your deal') || ': the other side signed the agreement.');
  end if;
  update public.threads set updated_at = now() where id = t;
end $$;

-- ---------------------------------------------------------------------
-- 6. OreLink runs the deal (admins move it forward step by step)
-- Steps: signed, assay, paid, loaded, transit, delivered, closed
-- ---------------------------------------------------------------------
create or replace function public.desk_update(t uuid, k text, note text default null, extra jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  th public.threads; me uuid := auth.uid();
  keys text[] := array['signed','assay','paid','loaded','transit','delivered','closed'];
  labels text[] := array['Agreement signed','Grade confirmed','Buyer paid into the OreLink holding account','Load prepared and weighed at the site','Load in transit','Delivered and weighed','Seller paid. Deal closed'];
  i int; nxt text; dk jsonb; ln text;
begin
  if not public.is_admin(me) then raise exception 'Only the OreLink team can update deals.'; end if;
  select * into th from public.threads where id = t for update;
  if th.id is null then raise exception 'Deal not found.'; end if;

  if k = 'cancelled' then
    update public.threads set deal = deal || jsonb_build_object('st', 'declined', 'cancelled_by_orelink', now()),
      desk = coalesce(desk, '{}'::jsonb) || jsonb_build_object('cancelled', jsonb_build_object('at', now(), 'note', coalesce(note, ''))), updated_at = now()
    where id = t;
    ln := E'⛔ OreLink cancelled this deal' || coalesce('. ' || nullif(trim(note), ''), '');
    perform public.deal_line(t, me, 'system', ln);
    perform public.notify(th.owner, t, 'Deal cancelled by OreLink', ln);
    perform public.notify(th.other, t, 'Deal cancelled by OreLink', ln);
    return;
  end if;

  i := array_position(keys, k);
  if i is null then raise exception 'Unknown step.'; end if;
  if coalesce(th.deal->>'st', '') <> 'active' then raise exception 'This deal is not active.'; end if;
  nxt := case when i < array_length(keys, 1) then keys[i + 1] else 'closed' end;
  dk := coalesce(th.desk, '{}'::jsonb);
  dk := jsonb_set(dk, array['steps', k], jsonb_build_object('at', now(), 'note', coalesce(trim(note), '')) || coalesce(extra, '{}'::jsonb), true);
  dk := dk || jsonb_build_object('step', nxt);
  update public.threads set desk = dk, updated_at = now() where id = t;
  ln := E'\U0001F7E1 OreLink: ' || labels[i] || coalesce('. ' || nullif(trim(note), ''), '');
  perform public.deal_line(t, me, 'system', ln, jsonb_build_object('step', k));
  perform public.notify(th.owner, t, labels[i], coalesce(th.title, 'Your deal') || ': ' || ln);
  perform public.notify(th.other, t, labels[i], coalesce(th.title, 'Your deal') || ': ' || ln);
  if k = 'closed' then
    update public.threads set deal = deal || jsonb_build_object('st', 'done', 'done_at', now()) where id = t;
    perform public.deal_line(t, me, 'system', E'\U0001F389 Deal complete. Please rate the deal.');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 7. Assays: partner labs, sealed samples, lab results
-- ---------------------------------------------------------------------
create table if not exists public.labs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text,
  tests text,
  fee text,
  days text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.labs enable row level security;
drop policy if exists "members see labs" on public.labs;
create policy "members see labs" on public.labs for select to authenticated using (active or public.is_admin());
drop policy if exists "admins manage labs" on public.labs;
create policy "admins manage labs" on public.labs for all to authenticated using (public.is_admin()) with check (public.is_admin());

create table if not exists public.assays (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads on delete cascade,
  lab_id uuid references public.labs on delete set null,
  method text not null check (method in ('sampler', 'seller')),
  payer text not null check (payer in ('buyer', 'seller', 'split')),
  status text not null default 'requested'
    check (status in ('requested','declined','booked','sampled','at_lab','results','accepted','disputed','cancelled')),
  requested_by uuid not null references public.profiles on delete cascade,
  seal_no text, place text, sampled_at timestamptz,
  element text, result numeric, result_unit text, method_used text, cert_path text, note text,
  decided jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.assays enable row level security;
drop policy if exists "deal parties see assays" on public.assays;
create policy "deal parties see assays" on public.assays for select to authenticated
  using (public.in_thread(thread_id) or public.is_admin());

create or replace function public.request_assay(t uuid, lab uuid, how text, pays text)
returns void language plpgsql security definer set search_path = public as $$
declare th public.threads; me uuid := auth.uid(); aid uuid;
begin
  select * into th from public.threads where id = t;
  if th.id is null or (th.owner <> me and th.other <> me) then raise exception 'This deal is not yours.'; end if;
  if coalesce(th.deal->>'st', '') <> 'active' then raise exception 'Both must sign the agreement first.'; end if;
  if not exists (select 1 from public.labs where id = lab and active) then raise exception 'Choose a lab.'; end if;
  if exists (select 1 from public.assays where thread_id = t and status not in ('declined','cancelled','accepted','disputed')) then
    raise exception 'An assay is already in progress.';
  end if;
  insert into public.assays (thread_id, lab_id, method, payer, requested_by) values (t, lab, how, pays, me) returning id into aid;
  perform public.deal_line(t, me, 'assay', E'\U0001F9EA Assay requested', jsonb_build_object('a', aid));
  perform public.notify(case when th.owner = me then th.other else th.owner end, t, 'Assay requested',
    coalesce(th.title, 'Your deal') || ': accept or decline the assay request.');
end $$;

create or replace function public.assay_respond(a uuid, yes boolean)
returns void language plpgsql security definer set search_path = public as $$
declare aa public.assays; th public.threads; me uuid := auth.uid();
begin
  select * into aa from public.assays where id = a for update;
  select * into th from public.threads where id = aa.thread_id;
  if aa.id is null or (th.owner <> me and th.other <> me) then raise exception 'Not your deal.'; end if;
  if aa.requested_by = me then raise exception 'The other side must answer this.'; end if;
  if aa.status <> 'requested' then raise exception 'Already answered.'; end if;
  update public.assays set status = case when yes then 'booked' else 'declined' end, updated_at = now() where id = a;
  perform public.deal_line(th.id, me, 'system', case when yes then E'\U0001F9EA Assay accepted. OreLink is booking the sampler and lab.' else 'Assay request declined' end);
  perform public.notify(aa.requested_by, th.id, case when yes then 'Assay accepted' else 'Assay declined' end, coalesce(th.title, 'Your deal'));
end $$;

-- OreLink team records sampling and results.
create or replace function public.admin_assay(a uuid, st text, info jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare aa public.assays; th public.threads; me uuid := auth.uid(); ln text;
begin
  if not public.is_admin(me) then raise exception 'Only the OreLink team can update assays.'; end if;
  select * into aa from public.assays where id = a for update;
  if aa.id is null then raise exception 'Assay not found.'; end if;
  if st not in ('booked','sampled','at_lab','results','cancelled') then raise exception 'Unknown status.'; end if;
  if st = 'results' and (info->>'result') is null then raise exception 'Enter the result.'; end if;
  update public.assays set
    status = st,
    seal_no = coalesce(nullif(info->>'seal_no', ''), seal_no),
    place = coalesce(nullif(info->>'place', ''), place),
    sampled_at = case when st = 'sampled' then now() else sampled_at end,
    element = coalesce(nullif(info->>'element', ''), element),
    result = coalesce((nullif(info->>'result', ''))::numeric, result),
    result_unit = coalesce(nullif(info->>'unit', ''), result_unit),
    method_used = coalesce(nullif(info->>'method', ''), method_used),
    cert_path = coalesce(nullif(info->>'cert_path', ''), cert_path),
    note = coalesce(nullif(info->>'note', ''), note),
    decided = case when st = 'results' then '{}'::jsonb else decided end,
    updated_at = now()
  where id = a;
  select * into th from public.threads where id = aa.thread_id;
  ln := case st
    when 'sampled' then E'\U0001F512 Sample taken and sealed' || coalesce(' · tag ' || nullif(info->>'seal_no', ''), '')
    when 'at_lab' then E'\U0001F52C Sample received by the lab. Testing started.'
    when 'results' then E'\U0001F4CB Lab results are ready. Check them and accept or dispute.'
    when 'cancelled' then 'Assay cancelled by OreLink'
    else E'\U0001F9EA Sampler and lab booked' end;
  perform public.deal_line(th.id, me, 'system', ln, jsonb_build_object('a', a));
  perform public.notify(th.owner, th.id, 'Assay update', coalesce(th.title, 'Your deal') || ': ' || ln);
  perform public.notify(th.other, th.id, 'Assay update', coalesce(th.title, 'Your deal') || ': ' || ln);
end $$;

-- Both sides accept the result (or one disputes it).
create or replace function public.assay_decide(a uuid, choice text)
returns void language plpgsql security definer set search_path = public as $$
declare aa public.assays; th public.threads; me uuid := auth.uid(); dc jsonb; dk jsonb;
begin
  select * into aa from public.assays where id = a for update;
  select * into th from public.threads where id = aa.thread_id for update;
  if aa.id is null or (th.owner <> me and th.other <> me) then raise exception 'Not your deal.'; end if;
  if aa.status <> 'results' then raise exception 'There are no results to answer.'; end if;
  if choice not in ('accept', 'dispute') then raise exception 'Unknown choice.'; end if;
  dc := aa.decided || jsonb_build_object(me::text, choice);
  if choice = 'dispute' then
    update public.assays set decided = dc, status = 'disputed', updated_at = now() where id = a;
    perform public.deal_line(th.id, me, 'system', E'⚠️ Result disputed. OreLink will arrange a re-test.');
    perform public.notify(case when th.owner = me then th.other else th.owner end, th.id, 'Result disputed', coalesce(th.title, 'Your deal'));
  elsif (dc ? th.owner::text) and (dc ? th.other::text) then
    update public.assays set decided = dc, status = 'accepted', updated_at = now() where id = a;
    dk := coalesce(th.desk, '{}'::jsonb);
    if coalesce(dk->>'step', '') = 'assay' then
      dk := jsonb_set(dk, '{steps,assay}', jsonb_build_object('at', now(), 'note',
              public.fmtn(aa.result) || ' ' || coalesce(aa.result_unit, '') || coalesce(' ' || aa.element, '')), true);
      dk := dk || jsonb_build_object('step', 'paid');
      update public.threads set desk = dk, updated_at = now() where id = th.id;
    end if;
    perform public.deal_line(th.id, me, 'system', E'✅ Both accepted the lab result. Next: the buyer pays into the OreLink holding account.');
    perform public.notify(th.owner, th.id, 'Grade confirmed', coalesce(th.title, 'Your deal'));
    perform public.notify(th.other, th.id, 'Grade confirmed', coalesce(th.title, 'Your deal'));
  else
    update public.assays set decided = dc, updated_at = now() where id = a;
    perform public.deal_line(th.id, me, 'system', 'One side accepted the lab result. Waiting for the other.');
  end if;
end $$;

-- Certificates and deal documents: private, per deal.
insert into storage.buckets (id, name, public, file_size_limit)
values ('deals', 'deals', false, 15728640)
on conflict (id) do nothing;

drop policy if exists "deal docs: admins upload" on storage.objects;
create policy "deal docs: admins upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'deals' and public.is_admin());
drop policy if exists "deal docs: parties and admins read" on storage.objects;
create policy "deal docs: parties and admins read" on storage.objects for select to authenticated
  using (bucket_id = 'deals' and (public.is_admin() or exists (
    select 1 from public.threads t where t.id::text = (storage.foldername(name))[1]
      and (t.owner = auth.uid() or t.other = auth.uid()))));

-- ---------------------------------------------------------------------
-- 8. Ratings: stars, quick tags, and how OreLink handled it
-- ---------------------------------------------------------------------
alter table public.ratings
  add column if not exists tags text[] not null default '{}',
  add column if not exists service text check (service is null or service in ('Smooth', 'Some delays', 'Problems'));

-- ---------------------------------------------------------------------
-- 9. Access
-- ---------------------------------------------------------------------
grant select, update on public.notices to authenticated;
grant select on public.deal_questions, public.deal_signatures, public.labs, public.assays to authenticated;
grant insert, update, delete on public.deal_questions, public.labs to authenticated;
grant all on public.notices, public.deal_questions, public.deal_signatures, public.labs, public.assays to service_role;
grant select, update on public.messages, public.threads to service_role;
grant select on public.contacts, public.profiles, public.admins to service_role;

grant execute on function public.ask_question(uuid, text, uuid) to authenticated;
grant execute on function public.answer_question(uuid, text) to authenticated;
grant execute on function public.deal_action(uuid, text, numeric, numeric, text) to authenticated;
grant execute on function public.sign_deal(uuid, text, text, text) to authenticated;
grant execute on function public.deal_buyer(uuid) to authenticated;
grant execute on function public.desk_update(uuid, text, text, jsonb) to authenticated;
grant execute on function public.request_assay(uuid, uuid, text, text) to authenticated;
grant execute on function public.assay_respond(uuid, boolean) to authenticated;
grant execute on function public.admin_assay(uuid, text, jsonb) to authenticated;
grant execute on function public.assay_decide(uuid, text) to authenticated;

-- Live updates for answers, assays and notifications.
do $$ begin
  begin alter publication supabase_realtime add table public.notices; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.assays; exception when duplicate_object then null; end;
end $$;
