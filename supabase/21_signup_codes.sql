-- =====================================================================
-- Part 21: sign-up codes by WhatsApp or Gmail.
-- New members give a Gmail address, a phone number and a password, then
-- confirm ONE of them with a 6-digit code. The password still logs them in.
-- Codes are made and checked only by the server (/api/signup/code and
-- /api/signup/verify), so this table has no rules for members at all.
-- Run once in Supabase > SQL Editor.
-- =====================================================================

create table if not exists public.signup_codes (
  user_id uuid not null references auth.users on delete cascade,
  via text not null check (via in ('wa', 'gmail')),
  target text not null,            -- 2637... for WhatsApp, the Gmail address for Gmail
  code_hash text,                  -- cleared once the code is used
  expires_at timestamptz,
  tries int not null default 0,    -- wrong guesses on the current code
  sends int not null default 0,    -- codes sent in the current hour
  window_start timestamptz,
  sent_at timestamptz,
  verified_at timestamptz,
  primary key (user_id, via)
);
alter table public.signup_codes enable row level security;
revoke all on public.signup_codes from anon, authenticated;
grant all on public.signup_codes to service_role;

-- Was the Gmail confirmed at sign-up? (The phone already has phone_verified.)
alter table public.contacts add column if not exists email_verified boolean not null default false;

-- Members still cannot mark their own details as confirmed. On the first save,
-- the phone or Gmail counts as confirmed only if it matches a used sign-up code.
create or replace function public.protect_contacts()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.email := (select email from auth.users where id = new.user_id);
  if not public.is_admin() then
    if tg_op = 'INSERT' then
      new.phone_verified := exists (select 1 from public.signup_codes s
        where s.user_id = new.user_id and s.via = 'wa' and s.verified_at is not null
          and s.target = regexp_replace(coalesce(new.phone, ''), '\D', '', 'g'));
      new.email_verified := exists (select 1 from public.signup_codes s
        where s.user_id = new.user_id and s.via = 'gmail' and s.verified_at is not null
          and lower(s.target) = lower(coalesce(new.email, '')));
    else
      new.phone_verified := old.phone_verified and coalesce(new.phone, '') = coalesce(old.phone, '');
      new.email_verified := old.email_verified and lower(coalesce(new.email, '')) = lower(coalesce(old.email, ''));
    end if;
  end if;
  return new;
end $$;

-- A member can only create their own profile after confirming a code.
-- (Admins, and scripts run in the SQL Editor, are not affected.)
create or replace function public.require_signup_code()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() = new.id and not public.is_admin() and not exists (
    select 1 from public.signup_codes s where s.user_id = new.id and s.verified_at is not null
  ) then
    raise exception 'Confirm your Gmail or phone number with the code first.';
  end if;
  return new;
end $$;
drop trigger if exists require_signup_code on public.profiles;
create trigger require_signup_code before insert on public.profiles
  for each row execute function public.require_signup_code();
