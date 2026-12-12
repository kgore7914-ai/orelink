-- =====================================================================
-- OreLink database, part 20: welcome message with the WhatsApp channel
--
-- When someone finishes signing up (their profile is created), OreLink
-- puts a welcome notification in their Notifications with the link to
-- the OreLink WhatsApp channel. If OreLink's WhatsApp number is switched
-- on, the app also sends the same welcome to their WhatsApp.
--
-- Run once in the Supabase SQL Editor. Running it again is safe.
-- =====================================================================

create or replace function public.welcome_notice()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.notices (user_id, title, body, data)
  values (new.id, 'Welcome to OreLink',
          'Follow the OreLink WhatsApp channel for price moves, mining news and app updates: https://whatsapp.com/channel/0029VbE213hDTkK04XkmPI3G',
          jsonb_build_object('type', 'welcome', 'url', 'https://whatsapp.com/channel/0029VbE213hDTkK04XkmPI3G'));
  return new;
end $$;

revoke all on function public.welcome_notice() from public, anon, authenticated;

drop trigger if exists profiles_welcome on public.profiles;
create trigger profiles_welcome after insert on public.profiles
  for each row execute function public.welcome_notice();
