-- =====================================================================
-- OreLink database, part 92: fixes found while testing with demo accounts
--
-- 1. Re-signing after OreLink cancels a deal. when OreLink cancelled a signed deal and the two
-- members then agreed a NEW offer, the old signatures were still there.
-- As soon as one side signed, the deal went live on the new terms without
-- the other side ever signing them.
-- Now: cancelling removes the old signatures and stops any running assay,
-- and only signatures made after the current offer was accepted count.
--
-- 2. Listings of SUSPENDED members stayed in the market and on the map,
--    so buyers could open deals the seller can no longer answer. They are
--    now hidden like closed accounts (the member, admins and anyone
--    already in a deal on that listing still see them).
--
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Running it again is safe.
-- =====================================================================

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
  -- Signatures from an earlier round (before this offer was accepted) no longer count.
  delete from public.deal_signatures
   where thread_id = t and signed_at < coalesce((th.deal->>'accepted_at')::timestamptz, '-infinity'::timestamptz);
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
    -- The old agreement and any running assay end with the cancellation,
    -- so a new offer has to be signed again by both sides.
    delete from public.deal_signatures where thread_id = t;
    update public.assays set status = 'cancelled', updated_at = now()
     where thread_id = t and status in ('requested','booked','sampled','at_lab','results');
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


-- 2. Hide suspended members' listings ----------------------------------
create or replace function public.in_deal_on(tbl text, item uuid, u uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.threads where item_type = tbl and item_id = item and (owner = u or other = u))
$$;
revoke all on function public.in_deal_on(text, uuid, uuid) from public, anon;
grant execute on function public.in_deal_on(text, uuid, uuid) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['listings','equipment','services'] loop
    execute format('drop policy if exists "hide suspended members" on public.%I', t);
    execute format($p$create policy "hide suspended members" on public.%I as restrictive for select
      using (user_id = auth.uid() or public.is_admin()
             or not exists (select 1 from public.suspensions s where s.user_id = %I.user_id)
             or public.in_deal_on(%L, id))$p$, t, t, t);
  end loop;
end $$;
