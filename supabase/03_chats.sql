-- =====================================================================
-- OreLink database, part 3: chats
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- (If the RLS warning appears, choose "Run and enable RLS".)
-- =====================================================================

-- Latest message on each chat, for the chats list and unread badges.
alter table public.threads
  add column if not exists last_body text,
  add column if not exists last_sender uuid,
  add column if not exists last_at timestamptz not null default now();

create or replace function public.touch_thread()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.threads
     set last_body = left(new.body, 140), last_sender = new.sender, last_at = new.created_at, updated_at = now()
   where id = new.thread_id;
  return new;
end $$;

drop trigger if exists touch_thread on public.messages;
create trigger touch_thread after insert on public.messages
  for each row execute function public.touch_thread();

-- Blocked members cannot message each other (either direction).
create or replace function public.thread_blocked(t uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.threads th join public.blocks b
      on (b.blocker = th.owner and b.blocked = th.other) or (b.blocker = th.other and b.blocked = th.owner)
    where th.id = t
  )
$$;

drop policy if exists "verified participants send" on public.messages;
create policy "verified participants send" on public.messages
  for insert to authenticated with check (
    sender = auth.uid() and public.in_thread(thread_id) and public.is_verified() and not public.thread_blocked(thread_id)
  );

grant execute on function public.thread_blocked(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Offers and deal progress inside a chat (prototype dealCard):
-- Enquiry -> Offer -> Accepted -> Done. Each step also posts a line in the chat.
-- Only the people in the chat can act, and only the right person per step.
-- ---------------------------------------------------------------------
create or replace function public.deal_action(t uuid, act text, price text default null, qty text default null, note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  th public.threads;
  me uuid := auth.uid();
  d jsonb;
  st text;
  line text;
  dn jsonb;
begin
  select * into th from public.threads where id = t for update;
  if th.id is null or (th.owner <> me and th.other <> me) then raise exception 'This chat is not yours.'; end if;
  if not public.is_verified(me) then raise exception 'Get verified to make offers.'; end if;
  if public.thread_blocked(t) then raise exception 'You cannot make offers in this chat.'; end if;

  d := coalesce(th.deal, '{}'::jsonb);
  st := coalesce(d->>'st', '');

  if act = 'offer' then
    if coalesce(trim(price), '') = '' then raise exception 'Enter the price'; end if;
    if st not in ('', 'declined') and not (st = 'offer' and d->>'by' <> me::text) then
      raise exception 'There is already an offer or an agreed deal in this chat.';
    end if;
    d := jsonb_build_object('st', 'offer', 'by', me, 'price', left(trim(price), 120),
           'qty', left(coalesce(trim(qty), ''), 120), 'note', left(coalesce(trim(note), ''), 600), 'ts', now());
    line := E'\U0001F4C4 Offer: ' || d->>'price' || case when d->>'qty' <> '' then ' for ' || (d->>'qty') else '' end
            || case when d->>'note' <> '' then '. ' || (d->>'note') else '' end;
  elsif act = 'accept' then
    if st <> 'offer' or d->>'by' = me::text then raise exception 'Only the other side can accept this offer.'; end if;
    d := d || jsonb_build_object('st', 'accepted', 'doneBy', '{}'::jsonb, 'accepted_at', now());
    line := E'✅ Offer accepted';
  elsif act = 'decline' then
    if st <> 'offer' or d->>'by' = me::text then raise exception 'Only the other side can decline this offer.'; end if;
    d := d || jsonb_build_object('st', 'declined');
    line := 'Offer declined';
  elsif act = 'cancel' then
    if not (st = 'accepted' or (st = 'offer' and d->>'by' = me::text)) then raise exception 'Nothing to cancel.'; end if;
    d := d || jsonb_build_object('st', 'declined');
    line := 'Deal cancelled or offer withdrawn';
  elsif act = 'done' then
    if st <> 'accepted' then raise exception 'Accept an offer first.'; end if;
    dn := coalesce(d->'doneBy', '{}'::jsonb) || jsonb_build_object(me::text, true);
    d := d || jsonb_build_object('doneBy', dn);
    if (dn ? th.owner::text) and (dn ? th.other::text) then
      d := d || jsonb_build_object('st', 'done', 'done_at', now());
      line := E'\U0001F389 Deal completed';
    else
      line := 'Marked as done by one side';
    end if;
  else
    raise exception 'Unknown action';
  end if;

  update public.threads set deal = d, updated_at = now() where id = t;
  insert into public.messages (thread_id, sender, body) values (t, me, line);
end $$;

grant execute on function public.deal_action(uuid, text, text, text, text) to authenticated;
