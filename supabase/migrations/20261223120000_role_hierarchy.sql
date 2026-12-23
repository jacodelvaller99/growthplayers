-- Jerarquía de roles.
--   1. Nadie se cambia el rol desde el cliente. El trigger anterior era SECURITY
--      DEFINER: ahí current_user siempre es el dueño de la función, nunca
--      'authenticated', así que jamás se activaba.
--   2. A un SuperAdmin solo lo cambia otro SuperAdmin.
--   3. La cuenta principal (dueño) solo se cambia a sí misma.
-- Las RPC (admin_set_user_role, admin_sync_tier, canje de código) siguen igual:
-- corren como postgres y pasan por la regla 1; las reglas 2 y 3 usan auth.uid().

create or replace function public.prevent_privilege_escalation_profiles()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and (
       new.is_admin          is distinct from old.is_admin
    or new.is_superadmin     is distinct from old.is_superadmin
    or new.is_mentor         is distinct from old.is_mentor
    or new.subscription_tier is distinct from old.subscription_tier) then
    raise exception 'No autorizado: el rol y la membresía no se cambian desde el cliente';
  end if;
  return new;
end $$;

create or replace function public.guard_role_hierarchy()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  -- ponytail: un solo dueño, fijo aquí. Si cambia, se cambia esta línea y OWNER_ID en admin-set-password.
  dueno constant uuid := '2ecdb025-0bbd-4291-8f3f-404f36f87d19';
  yo uuid := auth.uid();
begin
  if yo is null then return new; end if; -- servidor
  if old.id = dueno and yo <> dueno and (
       new.is_admin, new.is_superadmin, new.is_mentor, new.full_admin_panel, new.private_from_staff,
       new.role, new.subscription_tier, new.subscription_expires_at, new.subscription_type
     ) is distinct from (
       old.is_admin, old.is_superadmin, old.is_mentor, old.full_admin_panel, old.private_from_staff,
       old.role, old.subscription_tier, old.subscription_expires_at, old.subscription_type) then
    raise exception 'La cuenta principal solo la cambia su dueño';
  end if;
  if (coalesce(old.is_superadmin, false) or coalesce(new.is_superadmin, false))
     and (new.is_admin, new.is_superadmin, new.is_mentor) is distinct from (old.is_admin, old.is_superadmin, old.is_mentor)
     and not exists (select 1 from profiles where id = yo and is_superadmin) then
    raise exception 'A un SuperAdmin solo lo cambia otro SuperAdmin';
  end if;
  return new;
end $$;
revoke all on function public.guard_role_hierarchy() from public, anon, authenticated;

-- «a_» para que corra antes que los demás: los otros guardas revierten en silencio.
drop trigger if exists a_guard_role_hierarchy on public.profiles;
create trigger a_guard_role_hierarchy before update on public.profiles
  for each row execute function public.guard_role_hierarchy();