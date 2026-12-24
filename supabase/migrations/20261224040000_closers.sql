-- Rango closer: usa la app como cualquier mentee y, en el admin, solo Ventas y solo sus llamadas.
--
--   sales_closers          quién es closer. solo_closer = su cuenta nació para vender: no se cuenta como cliente.
--   sales_calls.closer_id  de quién es la llamada; null = solo la ve el panel completo.
--   sales_guides           qué decir, escrito con llamadas anteriores. El closer solo ve lo aprobado.
--
-- No cambia los roles que ya existen (is_admin, is_mentor) ni toca datos guardados.
-- Un closer lee y anota SOLO lo suyo. No ve la inversión de las campañas, no marca
-- cuotas cobradas, no firma contratos y no lee ninguna grabación. Idempotente.

create table if not exists public.sales_closers (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  nombre      text not null check (btrim(nombre) <> ''),
  activo      boolean not null default true,
  solo_closer boolean not null default false,
  created_at  timestamptz not null default now()
);
alter table public.sales_closers enable row level security;
revoke all on public.sales_closers from anon, authenticated;
grant select, insert, update on public.sales_closers to authenticated;

create or replace function public.panel_completo()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from profiles where id = auth.uid() and is_admin and full_admin_panel);
$$;
create or replace function public.es_closer()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from sales_closers where user_id = auth.uid() and activo);
$$;
revoke all on function public.panel_completo() from public, anon;
revoke all on function public.es_closer() from public, anon;
grant execute on function public.panel_completo() to authenticated;
grant execute on function public.es_closer() to authenticated;

drop policy if exists sales_closers_panel on public.sales_closers;
create policy sales_closers_panel on public.sales_closers for all to authenticated
  using ((select panel_completo())) with check ((select panel_completo()));
-- El equipo los lee para no contarlos como clientes; cada quien lee su propia fila.
drop policy if exists sales_closers_leer on public.sales_closers;
create policy sales_closers_leer on public.sales_closers for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.profiles p where p.id = auth.uid() and (p.is_admin or p.is_mentor)));

alter table public.sales_calls add column if not exists closer_id uuid references auth.users(id) on delete set null;
create index if not exists sales_calls_closer_idx on public.sales_calls (closer_id) where closer_id is not null;

-- Lo que un closer puede hacer con cada tabla.
drop policy if exists sales_calls_closer on public.sales_calls;
create policy sales_calls_closer on public.sales_calls for all to authenticated
  using (closer_id = auth.uid() and (select es_closer()))
  with check (closer_id = auth.uid() and (select es_closer()));

drop policy if exists sales_installments_closer_leer on public.sales_installments;
create policy sales_installments_closer_leer on public.sales_installments for select to authenticated
  using ((select es_closer()) and exists (select 1 from public.sales_calls c where c.id = call_id and c.closer_id = auth.uid()));
drop policy if exists sales_installments_closer_crear on public.sales_installments;
create policy sales_installments_closer_crear on public.sales_installments for insert to authenticated
  with check (pagada_at is null and intentos = 0 and (select es_closer())
    and exists (select 1 from public.sales_calls c where c.id = call_id and c.closer_id = auth.uid()));
drop policy if exists sales_installments_closer_borrar on public.sales_installments;
create policy sales_installments_closer_borrar on public.sales_installments for delete to authenticated
  using (pagada_at is null and (select es_closer())
    and exists (select 1 from public.sales_calls c where c.id = call_id and c.closer_id = auth.uid()));

drop policy if exists sales_programs_closer on public.sales_programs;
create policy sales_programs_closer on public.sales_programs for select to authenticated using ((select es_closer()));
drop policy if exists sales_contract_template_closer on public.sales_contract_template;
create policy sales_contract_template_closer on public.sales_contract_template for select to authenticated using ((select es_closer()));

drop policy if exists sales_contracts_closer_leer on public.sales_contracts;
create policy sales_contracts_closer_leer on public.sales_contracts for select to authenticated
  using ((select es_closer()) and exists (select 1 from public.sales_calls c where c.id = call_id and c.closer_id = auth.uid()));
-- Nace sin firmar y por el valor exacto de la venta.
drop policy if exists sales_contracts_closer_crear on public.sales_contracts;
create policy sales_contracts_closer_crear on public.sales_contracts for insert to authenticated
  with check ((select es_closer()) and firmado is false and drive_url is null and created_at = now()
    and exists (select 1 from public.sales_calls c where c.id = call_id and c.closer_id = auth.uid()
      and c.resultado = 'cerro' and c.vendido = valor));
-- «Deshacer» el recién hecho; después de una hora ya es un documento del negocio.
drop policy if exists sales_contracts_closer_borrar on public.sales_contracts;
create policy sales_contracts_closer_borrar on public.sales_contracts for delete to authenticated
  using ((select es_closer()) and firmado is false and created_at > now() - interval '1 hour'
    and exists (select 1 from public.sales_calls c where c.id = call_id and c.closer_id = auth.uid()));

create table if not exists public.sales_guides (
  id          uuid primary key default gen_random_uuid(),
  secciones   jsonb not null check (jsonb_typeof(secciones) = 'object'),
  llamadas    integer not null check (llamadas >= 3),
  estado      text not null default 'borrador' check (estado in ('borrador','aprobada')),
  created_by  uuid default auth.uid() references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  aprobada_at timestamptz
);
alter table public.sales_guides enable row level security;
revoke all on public.sales_guides from anon, authenticated;
grant select, insert, update on public.sales_guides to authenticated;
drop policy if exists sales_guides_panel on public.sales_guides;
create policy sales_guides_panel on public.sales_guides for all to authenticated
  using ((select panel_completo())) with check ((select panel_completo()));
drop policy if exists sales_guides_closer on public.sales_guides;
create policy sales_guides_closer on public.sales_guides for select to authenticated
  using (estado = 'aprobada' and (select es_closer()));

-- Reglas que una policy no puede decir: comparan la fila de antes con la nueva.
create or replace function public.sales_calls_regla_closer()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or panel_completo() then return coalesce(new, old); end if;
  if tg_op = 'INSERT' then
    new.closer_id := auth.uid(); new.user_id := null; new.created_at := now();
    return new;
  end if;
  if exists (select 1 from sales_contracts where call_id = old.id) then raise exception 'esta venta ya tiene contrato'; end if;
  if exists (select 1 from sales_installments where call_id = old.id and pagada_at is not null) then
    raise exception 'esta venta ya tiene cuotas cobradas';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.user_id is distinct from old.user_id or new.closer_id is distinct from old.closer_id
     or new.id <> old.id or new.created_at <> old.created_at then
    raise exception 'eso solo lo cambia el panel completo';
  end if;
  return new;
end $$;
revoke all on function public.sales_calls_regla_closer() from public, anon, authenticated;
drop trigger if exists sales_calls_regla_closer on public.sales_calls;
create trigger sales_calls_regla_closer before insert or update or delete on public.sales_calls
  for each row execute function public.sales_calls_regla_closer();

-- Un closer elige la campaña por su nombre; lo que costó no se le entrega.
create or replace function public.campanas_closer()
returns table (id uuid, nombre text) language sql stable security definer set search_path = public, pg_temp as $$
  select c.id, c.nombre from sales_campaigns c where es_closer() order by c.nombre;
$$;
revoke all on function public.campanas_closer() from public, anon;
grant execute on function public.campanas_closer() to authenticated;

-- El enlace de Google también es para closers. Igual que antes para admins y mentores.
create or replace function public.meet_link(p_mentor uuid)
returns table (token uuid, last_seen_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from profiles p where p.id = auth.uid()
      and (p.is_admin or (p.is_mentor and p_mentor = auth.uid()))
  ) and not (es_closer() and p_mentor = auth.uid()) then
    raise exception 'sin permiso';
  end if;
  if not exists (select 1 from profiles p where p.id = p_mentor and (p.is_admin or p.is_mentor))
     and not exists (select 1 from sales_closers c where c.user_id = p_mentor and c.activo) then
    raise exception 'sin permiso';
  end if;
  insert into meet_links (mentor_id) values (p_mentor) on conflict (mentor_id) do nothing;
  return query select l.token, l.last_seen_at from meet_links l where l.mentor_id = p_mentor;
end $$;
revoke all on function public.meet_link(uuid) from public, anon;
grant execute on function public.meet_link(uuid) to authenticated;

-- Un closer no es un cliente: fuera de la lista de clientes. Lo demás, igual que antes.
create or replace function public.mentor_board()
returns table(user_id uuid, name text, mentor_id uuid, joined_at timestamptz, assigned_at timestamptz,
  last_checkin_date date, sessions_count integer, last_session_date date)
language sql stable security definer set search_path = public as $$
  with me as (
    select coalesce(is_admin, false) as is_admin, coalesce(is_mentor, false) as is_mentor
    from public.profiles where id = auth.uid()
  )
  select
    up.user_id,
    up.name,
    a.mentor_id,
    up.created_at,
    a.assigned_at,
    (select max(dc.date) from public.daily_checkins dc where dc.user_id = up.user_id),
    (select count(*)::int from public.mentorship_sessions ms where ms.user_id = up.user_id),
    (select max(ms.session_date) from public.mentorship_sessions ms where ms.user_id = up.user_id)
  from public.user_profiles up
  left join public.profiles p on p.id = up.user_id
  left join public.mentor_assignments a on a.user_id = up.user_id
  cross join me
  where not coalesce(p.is_admin, false)
    and not coalesce(p.is_mentor, false)
    and not exists (select 1 from public.sales_closers sc where sc.user_id = up.user_id and sc.solo_closer)
    and (me.is_admin or (me.is_mentor and a.mentor_id = auth.uid()));
$$;
