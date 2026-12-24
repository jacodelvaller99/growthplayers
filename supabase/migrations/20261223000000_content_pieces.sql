-- Contenido: de lo que se habla en las mentorías a piezas publicadas.
--
--   content_pieces  una fila por pieza, con su paso. Solo la ve el equipo.
--   content_link    la clave con la que Claude Code lee lo aprobado (una para la empresa).
--
-- Claude ve únicamente piezas ya aprobadas por una persona, nunca clientes ni
-- sesiones; puede dejar enlaces y pasar una pieza editada a «por publicar».
-- Aprobar y publicar es solo del equipo. Solo agrega; idempotente.

create table if not exists public.content_pieces (
  id           uuid primary key default gen_random_uuid(),
  tema         text not null,
  titulo       text not null,
  guion        jsonb not null default '[]',
  tomas        jsonb not null default '[]',
  carrusel     jsonb not null default '[]',
  texto        text not null default '',
  estado       text not null default 'propuesta'
               check (estado in ('propuesta','por_grabar','por_editar','por_publicar','publicada','descartada')),
  material     text check (material is null or material ~ '^https://'),
  tomas_ia     text check (tomas_ia is null or tomas_ia ~ '^https://'),
  enlace       text check (enlace   is null or enlace   ~ '^https://'),
  nota         text,
  created_by   uuid default auth.uid() references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  publicada_at timestamptz
);
create index if not exists content_pieces_created_idx on public.content_pieces (created_at desc);

alter table public.content_pieces enable row level security;
revoke all on public.content_pieces from anon, authenticated;
grant select, insert, update on public.content_pieces to authenticated;
drop policy if exists content_pieces_equipo on public.content_pieces;
create policy content_pieces_equipo on public.content_pieces for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and (p.is_admin or p.is_mentor)))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and (p.is_admin or p.is_mentor)));

-- Sin policies a propósito: solo se llega por las funciones de abajo.
create table if not exists public.content_link (
  unica        boolean primary key default true check (unica),
  token        uuid not null default gen_random_uuid(),
  last_seen_at timestamptz
);
alter table public.content_link enable row level security;
revoke all on public.content_link from anon, authenticated;

-- La clave para conectar Claude Code. p_nueva = true deja sin efecto la anterior.
create or replace function public.contenido_token(p_nueva boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not exists (select 1 from profiles p where p.id = auth.uid() and p.is_admin and p.full_admin_panel) then
    raise exception 'sin permiso';
  end if;
  insert into content_link (unica) values (true) on conflict (unica) do nothing;
  if p_nueva then update content_link set token = gen_random_uuid(), last_seen_at = null where unica; end if;
  select token into v from content_link where unica;
  return v;
end $$;
revoke all on function public.contenido_token(boolean) from public, anon;
grant execute on function public.contenido_token(boolean) to authenticated;

-- Lo aprobado que falta grabar o editar.
create or replace function public.contenido_para_claude(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update content_link set last_seen_at = now() where token = p_token;
  if not found then raise exception 'clave inválida'; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(c) - 'created_by' order by c.created_at)
    from content_pieces c where c.estado in ('por_grabar', 'por_editar')), '[]'::jsonb);
end $$;

-- Lo que Claude deja hecho. p_listo solo sirve para una pieza en edición que ya tiene video.
create or replace function public.contenido_de_claude(
  p_token uuid, p_id uuid, p_tomas_ia text default null, p_enlace text default null,
  p_nota text default null, p_listo boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare v text;
begin
  update content_link set last_seen_at = now() where token = p_token;
  if not found then raise exception 'clave inválida'; end if;
  update content_pieces c set
    tomas_ia = coalesce(p_tomas_ia, c.tomas_ia),
    enlace   = coalesce(p_enlace, c.enlace),
    nota     = coalesce(left(p_nota, 1000), c.nota),
    estado   = case when p_listo and c.estado = 'por_editar' and coalesce(p_enlace, c.enlace) is not null
                    then 'por_publicar' else c.estado end
  where c.id = p_id and c.estado in ('por_grabar', 'por_editar')
  returning c.estado into v;
  if v is null then raise exception 'esa pieza no está por grabar ni por editar'; end if;
  return v;
end $$;
revoke all on function public.contenido_para_claude(uuid) from public;
revoke all on function public.contenido_de_claude(uuid, uuid, text, text, text, boolean) from public;
grant execute on function public.contenido_para_claude(uuid) to anon, authenticated;
grant execute on function public.contenido_de_claude(uuid, uuid, text, text, text, boolean) to anon, authenticated;
