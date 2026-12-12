-- =====================================================================
-- OreLink database, part 5: payments (Paynow)
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- (If the RLS warning appears, choose "Run and enable RLS".)
--
-- Payments are created and updated ONLY by OreLink's server (using the
-- secret service key). Members can read their own payments; admins can
-- read all. Nobody can mark a payment as paid from the browser.
-- =====================================================================

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  reference text not null unique,
  purpose text not null default 'registration',
  amount numeric(10,2) not null,
  method text not null,
  phone text,
  status text not null default 'Created',
  paid boolean not null default false,
  paynow_ref text,
  poll_url text,
  instructions text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz
);
alter table public.payments enable row level security;
create index if not exists payments_user on public.payments (user_id, created_at desc);

drop policy if exists "see your own payments, admins see all" on public.payments;
create policy "see your own payments, admins see all" on public.payments
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

grant select on public.payments to authenticated;
grant all on public.payments to service_role;

-- The server also needs to write KYC payment references when a payment succeeds.
grant all on public.kyc to service_role;
grant select on public.profiles, public.contacts to service_role;
