-- Grabaciones de Google Meet → ficha del cliente, con el mentor aprobando.
--
--   mentor_id     quién dio la sesión (sale del enlace de su cuenta de Google)
--   client_email  a quién se citó en la agenda (identidad; no el nombre del archivo)
--   draft         lo que propone la IA. Nada llega al cliente ni a Norman hasta aprobar.
--   status 'ready' = borrador listo, falta que el mentor lo apruebe
--
-- Solo agrega: no borra ni cambia filas existentes. Idempotente.

alter table public.plaud_imports
  add column if not exists mentor_id uuid references auth.users(id) on delete set null,
  add column if not exists client_email text,
  add column if not exists draft jsonb;

alter table public.plaud_imports drop constraint if exists plaud_imports_status_check;
alter table public.plaud_imports add constraint plaud_imports_status_check
  check (status in ('pending_review','processing','ready','imported','ignored','error'));

create index if not exists plaud_imports_mentor_idx on public.plaud_imports (mentor_id, status);

-- Un mentor ve solo las sesiones que él mismo dio (los admins ya ven todas).
drop policy if exists plaud_imports_mentor_select on public.plaud_imports;
create policy plaud_imports_mentor_select on public.plaud_imports
  for select to authenticated using (
    mentor_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_mentor)
  );

-- Lo de una cuenta privada solo lo ve esa cuenta (igual que 20261209000000).
drop policy if exists private_owner_only on public.plaud_imports;
create policy private_owner_only on public.plaud_imports as restrictive
  for all to authenticated
  using (matched_user_id is null or matched_user_id = auth.uid() or not public.is_private_user(matched_user_id::text))
  with check (matched_user_id is null or matched_user_id = auth.uid() or not public.is_private_user(matched_user_id::text));

-- Enlace de cada mentor. Sin policies a propósito: solo se lee por la función.
create table if not exists public.meet_links (
  mentor_id    uuid primary key references auth.users(id) on delete cascade,
  token        uuid not null unique default gen_random_uuid(),
  last_seen_at timestamptz,
  created_at   timestamptz not null default now()
);
alter table public.meet_links enable row level security;
revoke all on public.meet_links from anon, authenticated;

-- El equipo pide su enlace; un admin puede pedir el de otro mentor.
create or replace function public.meet_link(p_mentor uuid)
returns table (token uuid, last_seen_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from profiles p where p.id = auth.uid()
      and (p.is_admin or (p.is_mentor and p_mentor = auth.uid()))
  ) or not exists (
    select 1 from profiles p where p.id = p_mentor and (p.is_admin or p.is_mentor)
  ) then
    raise exception 'sin permiso';
  end if;
  insert into meet_links (mentor_id) values (p_mentor) on conflict (mentor_id) do nothing;
  return query select l.token, l.last_seen_at from meet_links l where l.mentor_id = p_mentor;
end $$;
revoke all on function public.meet_link(uuid) from public, anon;
grant execute on function public.meet_link(uuid) to authenticated;

-- Correo de la cita → cuenta del cliente. Solo el servidor.
create or replace function public.user_id_by_email(p_email text)
returns uuid language sql stable security definer set search_path = public as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1;
$$;
revoke all on function public.user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.user_id_by_email(text) to service_role;
