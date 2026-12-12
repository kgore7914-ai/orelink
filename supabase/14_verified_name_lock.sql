-- OreLink: a verified member's name matches their ID, so they can't change it
-- themselves (OreLink admins can). Run once in Supabase -> SQL Editor.

create or replace function public.lock_verified_name()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.name is distinct from old.name
     and auth.uid() is not null and auth.uid() = old.id
     and exists (select 1 from public.verifications v where v.user_id = old.id)
     and not public.is_admin() then
    raise exception 'Your verified name matches your ID. Contact OreLink support to change it.';
  end if;
  return new;
end $$;

drop trigger if exists lock_verified_name on public.profiles;
create trigger lock_verified_name before update of name on public.profiles
  for each row execute function public.lock_verified_name();
