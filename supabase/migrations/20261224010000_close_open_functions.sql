-- Cierra puertas que ya estaban abiertas en la base. Idempotente; no borra datos.
--   1. Tres funciones SECURITY DEFINER sin uso en ninguna app: dos le creían al p_admin_id
--      que mandaba quien llamaba, y una gastaba códigos sin sesión.
--   2. merge_wearable_daily escribe datos de salud de cualquiera: solo la usa el servidor.
--   3. Un cliente podía crear o cambiar su propia membresía. Ahora solo la lee.
--   4. La comunidad se podía leer sin cuenta.
revoke all on function public.admin_activate_membership(uuid, uuid, text, timestamptz, numeric, text, text) from public, anon, authenticated;
revoke all on function public.admin_create_access_code(uuid, text, text, integer, timestamptz, text, text) from public, anon, authenticated;
revoke all on function public.redeem_access_code(text) from public, anon, authenticated;
revoke all on function public.merge_wearable_daily(jsonb) from public, anon, authenticated;
grant execute on function public.merge_wearable_daily(jsonb) to service_role;

-- Leer lo propio sigue en user_own_memberships; canjear un código entra por redeem_access_code_for_user.
drop policy if exists admin_all_memberships on public.user_memberships;
create policy admin_all_memberships on public.user_memberships for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin));

-- Las publicaciones se leían sin iniciar sesión.
alter policy community_read_all on public.community_posts to authenticated;
alter policy community_comments_read on public.community_reactions to authenticated;
