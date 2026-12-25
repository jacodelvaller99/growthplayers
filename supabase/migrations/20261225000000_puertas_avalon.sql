-- Puertas: qué puede abrir cada persona. Y Avalon, el primer espacio con puerta cerrada.
--
--   access_doors          cada espacio: abierto para todos, o abierto por ciertos programas.
--   access_door_people    la excepción de una persona (abierta o cerrada). Manda sobre lo demás.
--   access_door_requests  quien pide entrar, con sus respuestas, y qué se decidió.
--   user_memberships.program_id  el nivel depende del programa, no de su nombre.
--   community_spaces.puerta      qué puerta cuida cada sala. null = la de «comunidad».
--   avalon_miembros / avalon_victorias   el reto de 21 días. Compartir el avance lo elige cada quien.
--
-- NADIE PIERDE NADA AL APLICARLA: todo lo que existe nace abierto para todos; solo
-- «avalon», que es nuevo, nace cerrado. No borra ni cambia datos guardados. Idempotente.
-- Va ANTES de publicar el código que la usa.

-- ─── 1. Tablas ───────────────────────────────────────────────────────────────
create table if not exists public.access_doors (
  id          text primary key check (id ~ '^[a-z_]{2,30}$'),
  nombre      text not null check (btrim(nombre) <> ''),
  abierta     boolean not null default true,
  programas   uuid[] not null default '{}',
  pide_entrada boolean not null default false,
  orden       integer not null default 100
);
create table if not exists public.access_door_people (
  door_id    text not null references public.access_doors(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  abierta    boolean not null,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (door_id, user_id)
);
create index if not exists access_door_people_user_idx on public.access_door_people (user_id);
create table if not exists public.access_door_requests (
  id            uuid primary key default gen_random_uuid(),
  door_id       text not null references public.access_doors(id) on delete cascade,
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  respuestas    jsonb not null check (jsonb_typeof(respuestas) = 'array' and length(respuestas::text) <= 8000),
  estado        text not null default 'pendiente' check (estado in ('pendiente','aprobada','rechazada')),
  decidido_por  uuid references auth.users(id) on delete set null,
  decidido_at   timestamptz,
  created_at    timestamptz not null default now()
);
create unique index if not exists access_door_requests_una on public.access_door_requests (door_id, user_id) where estado = 'pendiente';

alter table public.user_memberships add column if not exists program_id uuid references public.sales_programs(id) on delete set null;
update public.user_memberships m set program_id = p.id from public.sales_programs p
  where m.program_id is null and m.activated_by = 'nivel' and btrim(m.notes) = p.nombre;
alter table public.community_spaces add column if not exists puerta text references public.access_doors(id) on delete restrict;

insert into public.access_doors (id, nombre, abierta, pide_entrada, orden) values
  ('norman', 'Norman', true, false, 10), ('mentoria', 'Mentoría', true, false, 20), ('programa', 'Programa', true, false, 30),
  ('bienestar', 'Bienestar', true, false, 40), ('comunidad', 'Comunidad', true, false, 50), ('avalon', 'Avalon', false, true, 60)
on conflict (id) do nothing;

-- ─── 2. ¿Puede abrir? ────────────────────────────────────────────────────────
-- Orden: administrador, excepción personal, abierta para todos, nivel vigente.
create or replace function public.puerta_motivo(p_puerta text, p_persona uuid)
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p_persona is null then 'cerrada'
    when exists (select 1 from profiles where id = p_persona and is_admin) then 'administrador'
    when e.abierta then 'persona_abierta'
    when e.abierta is false then 'persona_cerrada'
    when d.abierta then 'todos'
    when exists (select 1 from user_memberships m where m.user_id = p_persona and m.status = 'active'
      and (m.expires_at is null or m.expires_at > now()) and m.program_id = any (d.programas)) then 'nivel'
    else 'cerrada' end
  from (select 1) x
  left join access_doors d on d.id = p_puerta
  left join access_door_people e on e.door_id = p_puerta and e.user_id = p_persona;
$$;
create or replace function public.puede_abrir(p_puerta text, p_persona uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select puerta_motivo(p_puerta, p_persona) not in ('cerrada', 'persona_cerrada');
$$;
-- Preguntar por otra persona es del servidor; cada quien solo pregunta por sí mismo.
revoke all on function public.puerta_motivo(text, uuid) from public, anon, authenticated;
revoke all on function public.puede_abrir(text, uuid) from public, anon, authenticated;

create or replace function public.puedo_ver_sala(p_sala uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select puede_abrir(coalesce((select puerta from community_spaces where id = p_sala), 'comunidad'), auth.uid());
$$;
create or replace function public.puedo_ver_puerta(p_puerta text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select puede_abrir(coalesce(p_puerta, 'comunidad'), auth.uid());
$$;
create or replace function public.puedo_ver_post(p_post uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select puedo_ver_sala(space_id) from community_posts where id = p_post), false);
$$;
create or replace function public.puedo_ver_evento(p_evento uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select puedo_ver_sala(space_id) from community_events where id = p_evento), false);
$$;

create or replace function public.mis_puertas()
returns table (id text, nombre text, abierta boolean, pide_entrada boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select d.id, d.nombre, puede_abrir(d.id, auth.uid()), d.pide_entrada from access_doors d where auth.uid() is not null order by d.orden;
$$;
create or replace function public.puertas_de(p_persona uuid)
returns table (id text, nombre text, motivo text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not panel_completo() then raise exception 'sin permiso'; end if;
  return query select d.id, d.nombre, puerta_motivo(d.id, p_persona) from access_doors d order by d.orden;
end $$;

-- Aprobar abre la puerta en el mismo paso.
create or replace function public.decidir_entrada(p_id uuid, p_aprobar boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare r access_door_requests;
begin
  if not panel_completo() then raise exception 'sin permiso'; end if;
  update access_door_requests set estado = case when p_aprobar then 'aprobada' else 'rechazada' end, decidido_por = auth.uid(), decidido_at = now()
    where access_door_requests.id = p_id and estado = 'pendiente' returning * into r;
  if r.id is null then raise exception 'esa solicitud ya se decidió'; end if;
  if p_aprobar then
    insert into access_door_people (door_id, user_id, abierta) values (r.door_id, r.user_id, true)
      on conflict (door_id, user_id) do update set abierta = true, created_by = auth.uid(), created_at = now();
  end if;
end $$;

-- ─── 3. Quién lee y escribe ──────────────────────────────────────────────────
alter table public.access_doors enable row level security;
alter table public.access_door_people enable row level security;
alter table public.access_door_requests enable row level security;
revoke all on public.access_doors, public.access_door_people, public.access_door_requests from anon, authenticated;
grant select on public.access_doors to authenticated;
grant update (abierta, programas, pide_entrada) on public.access_doors to authenticated;
grant select, insert, update, delete on public.access_door_people to authenticated;
grant select on public.access_door_requests to authenticated;
grant insert (door_id, respuestas) on public.access_door_requests to authenticated;

drop policy if exists access_doors_leer on public.access_doors;
create policy access_doors_leer on public.access_doors for select to authenticated using (true);
drop policy if exists access_doors_panel on public.access_doors;
create policy access_doors_panel on public.access_doors for update to authenticated using ((select panel_completo())) with check ((select panel_completo()));
drop policy if exists access_door_people_panel on public.access_door_people;
create policy access_door_people_panel on public.access_door_people for all to authenticated using ((select panel_completo())) with check ((select panel_completo()));
drop policy if exists access_door_requests_leer on public.access_door_requests;
create policy access_door_requests_leer on public.access_door_requests for select to authenticated using (user_id = auth.uid() or (select panel_completo()));
drop policy if exists access_door_requests_pedir on public.access_door_requests;
create policy access_door_requests_pedir on public.access_door_requests for insert to authenticated
  with check (user_id = auth.uid() and estado = 'pendiente' and exists (select 1 from public.access_doors d where d.id = door_id and d.pide_entrada));

-- ─── 4. El candado de las salas ──────────────────────────────────────────────
-- RESTRICTIVAS: se suman (AND) a las que ya existen, también a own_community_posts (ALL).
drop policy if exists puerta_salas on public.community_spaces;
create policy puerta_salas on public.community_spaces as restrictive for all to authenticated
  using (public.puedo_ver_puerta(puerta)) with check (public.puedo_ver_puerta(puerta));
drop policy if exists puerta_miembros on public.space_members;
create policy puerta_miembros on public.space_members as restrictive for all to authenticated
  using (public.puedo_ver_sala(space_id)) with check (public.puedo_ver_sala(space_id));
drop policy if exists puerta_posts on public.community_posts;
create policy puerta_posts on public.community_posts as restrictive for all to authenticated
  using (public.puedo_ver_sala(space_id)) with check (public.puedo_ver_sala(space_id));
drop policy if exists puerta_comentarios on public.post_comments;
create policy puerta_comentarios on public.post_comments as restrictive for all to authenticated
  using (public.puedo_ver_post(post_id)) with check (public.puedo_ver_post(post_id));
drop policy if exists puerta_reacciones on public.community_reactions;
create policy puerta_reacciones on public.community_reactions as restrictive for all to authenticated
  using (public.puedo_ver_post(post_id)) with check (public.puedo_ver_post(post_id));
drop policy if exists puerta_eventos on public.community_events;
create policy puerta_eventos on public.community_events as restrictive for all to authenticated
  using (public.puedo_ver_sala(space_id)) with check (public.puedo_ver_sala(space_id));
drop policy if exists puerta_asistencia on public.event_rsvps;
create policy puerta_asistencia on public.event_rsvps as restrictive for all to authenticated
  using (public.puedo_ver_evento(event_id)) with check (public.puedo_ver_evento(event_id));

-- Quien creó una sala la puede editar, pero no quitarle el candado.
create or replace function public.guardar_puerta_sala()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is not null and not panel_completo()
     and new.puerta is distinct from (case when tg_op = 'UPDATE' then old.puerta end) then
    raise exception 'La puerta de una sala solo la cambia el panel completo';
  end if;
  return new;
end $$;
drop trigger if exists guardar_puerta_sala on public.community_spaces;
create trigger guardar_puerta_sala before insert or update on public.community_spaces for each row execute function public.guardar_puerta_sala();

-- Las fotos viven en un bucket público: cualquiera con el enlace las abre.
-- Por eso en una sala con puerta propia no se aceptan, hasta tener un bucket privado.
create or replace function public.sin_fotos_en_sala_cerrada()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.image_url is not null and exists (select 1 from community_spaces where id = new.space_id and puerta is not null) then
    raise exception 'En esta sala todavía no se pueden subir fotos';
  end if;
  return new;
end $$;
drop trigger if exists sin_fotos_en_sala_cerrada on public.community_posts;
create trigger sin_fotos_en_sala_cerrada before insert or update on public.community_posts for each row execute function public.sin_fotos_en_sala_cerrada();

-- ─── 5. Avalon ───────────────────────────────────────────────────────────────
create table if not exists public.avalon_miembros (
  user_id  uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  inicio   date not null default (now() at time zone 'America/Bogota')::date,
  comparte boolean not null default false
);
create table if not exists public.avalon_victorias (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  dia        date not null,
  fisica     boolean not null default false,
  mental     boolean not null default false,
  espiritual boolean not null default false,
  primary key (user_id, dia)
);
alter table public.avalon_miembros enable row level security;
alter table public.avalon_victorias enable row level security;
revoke all on public.avalon_miembros, public.avalon_victorias from anon, authenticated;
grant select, insert, update on public.avalon_miembros, public.avalon_victorias to authenticated;
drop policy if exists avalon_miembros_propio on public.avalon_miembros;
create policy avalon_miembros_propio on public.avalon_miembros for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and (select puedo_ver_puerta('avalon')));
drop policy if exists avalon_victorias_propio on public.avalon_victorias;
create policy avalon_victorias_propio on public.avalon_victorias for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and (select puedo_ver_puerta('avalon')));

-- Al grupo solo le llega el primer nombre y cuántos días, y solo de quien eligió compartir.
create or replace function public.avalon_grupo()
returns table (nombre text, dias integer) language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not puedo_ver_puerta('avalon') then raise exception 'sin permiso'; end if;
  return query
    select split_part(btrim(u.name), ' ', 1), count(v.dia)::int
    from avalon_miembros m join user_profiles u on u.user_id = m.user_id
    left join avalon_victorias v on v.user_id = m.user_id and v.fisica and v.mental and v.espiritual and v.dia between m.inicio and m.inicio + 20
    where m.comparte and puede_abrir('avalon', m.user_id)
    group by m.user_id, u.name order by 2 desc, 1;
end $$;

-- Su sala. La cuenta principal es la dueña.
insert into public.community_spaces (created_by, name, description, puerta)
  select p.id, 'Avalon', 'Lo que se habla aquí se queda aquí.', 'avalon' from public.profiles p
  where p.id = '2ecdb025-0bbd-4291-8f3f-404f36f87d19' and not exists (select 1 from public.community_spaces where puerta = 'avalon');

-- ─── 6. Todo cambio queda escrito ────────────────────────────────────────────
-- Las respuestas de una solicitud nunca van al historial.
create or replace function public.anotar_acceso()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  a jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  d jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  campos text[] := tg_argv[1]::text[];
  antes jsonb; despues jsonb;
begin
  select jsonb_object_agg(k, a -> k) into antes from unnest(campos) k where a ? k;
  select jsonb_object_agg(k, d -> k) into despues from unnest(campos) k where d ? k;
  if antes is not distinct from despues then return null; end if;
  insert into admin_audit_log (admin_id, action, target_type, target_id, metadata) values (
    (select id from profiles where id = auth.uid() and is_admin), 'acceso_' || tg_table_name,
    case when tg_argv[0] = 'user_id' or tg_table_name = 'profiles' then 'user' else tg_table_name end,
    coalesce(d, a) ->> tg_argv[0],
    jsonb_strip_nulls(jsonb_build_object('antes', antes, 'despues', despues)));
  return null;
end $$;

drop trigger if exists anotar_acceso on public.access_doors;
create trigger anotar_acceso after insert or update or delete on public.access_doors
  for each row execute function public.anotar_acceso('id', '{abierta,programas,pide_entrada}');
drop trigger if exists anotar_acceso on public.access_door_people;
create trigger anotar_acceso after insert or update or delete on public.access_door_people
  for each row execute function public.anotar_acceso('user_id', '{door_id,abierta}');
drop trigger if exists anotar_acceso on public.access_door_requests;
create trigger anotar_acceso after insert or update on public.access_door_requests
  for each row execute function public.anotar_acceso('user_id', '{door_id,estado}');
drop trigger if exists anotar_acceso on public.user_memberships;
create trigger anotar_acceso after insert or update or delete on public.user_memberships
  for each row execute function public.anotar_acceso('user_id', '{product,status,program_id,expires_at}');
drop trigger if exists anotar_acceso on public.sales_closers;
create trigger anotar_acceso after insert or update or delete on public.sales_closers
  for each row execute function public.anotar_acceso('user_id', '{activo}');
drop trigger if exists anotar_acceso on public.community_spaces;
create trigger anotar_acceso after update on public.community_spaces
  for each row execute function public.anotar_acceso('id', '{puerta}');
drop trigger if exists anotar_acceso on public.profiles;
create trigger anotar_acceso after update of is_admin, is_superadmin, is_mentor, full_admin_panel on public.profiles
  for each row execute function public.anotar_acceso('id', '{is_admin,is_superadmin,is_mentor,full_admin_panel}');

-- ─── 7. Quién llama qué ──────────────────────────────────────────────────────
revoke all on function public.guardar_puerta_sala(), public.sin_fotos_en_sala_cerrada(), public.anotar_acceso() from public, anon, authenticated;
revoke all on function public.puedo_ver_sala(uuid), public.puedo_ver_puerta(text), public.puedo_ver_post(uuid), public.puedo_ver_evento(uuid),
  public.mis_puertas(), public.puertas_de(uuid), public.decidir_entrada(uuid, boolean), public.avalon_grupo() from public, anon;
grant execute on function public.puedo_ver_sala(uuid), public.puedo_ver_puerta(text), public.puedo_ver_post(uuid), public.puedo_ver_evento(uuid),
  public.mis_puertas(), public.puertas_de(uuid), public.decidir_entrada(uuid, boolean), public.avalon_grupo() to authenticated;
