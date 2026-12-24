-- Tablero de ventas (/admin/tablero). Solo lo ve quien tiene el panel completo.
--
--   sales_campaigns     de dónde llegó la gente y cuánto costó.
--   sales_calls         una fila por llamada; asistio null = todavía sin dato.
--   sales_installments  lo que falta cobrar de cada venta.
--   sales_programs      precio, vigencia y entregables: lo que cambia de un contrato a otro.
--   sales_contract_template  el texto del contrato, una sola fila (no va en el código: es público).
--   sales_contracts     el contrato de cada venta; una vez guardado, su texto no cambia.
--
-- NULL siempre significa «sin dato»; el cero solo se guarda si alguien lo dijo.
-- No toca tablas existentes, no carga datos y no se conecta con Go High Level. Idempotente.

create table if not exists public.sales_campaigns (
  id         uuid primary key default gen_random_uuid(),
  nombre     text not null unique,
  inversion  numeric(12,2) check (inversion >= 0),
  contactos  integer check (contactos >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.sales_programs (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null unique,
  precio      numeric(12,2) check (precio > 0),
  vigencia    text not null,
  entregables text[] not null check (cardinality(entregables) > 0),
  activo      boolean not null default true
);

create table if not exists public.sales_calls (
  id          uuid primary key default gen_random_uuid(),
  fecha       date,
  campana_id  uuid references public.sales_campaigns(id) on delete set null,
  cliente     text,
  -- Su cuenta en la app. null = todavía no tiene o nadie la ha unido.
  user_id     uuid references auth.users(id) on delete set null,
  programa_id uuid references public.sales_programs(id) on delete set null,
  asistio     text check (asistio in ('si','no','cancelo')),
  oferta      boolean,
  resultado   text check (resultado in ('cerro','reserva','seg','no')),
  motivo      text check (motivo in ('pensar','dinero','familia','confianza','no_era')),
  vendido     numeric(12,2) check (vendido > 0),
  pagado      numeric(12,2) check (pagado >= 0),
  seguimiento date,
  cerrada_por uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint sales_calls_asistencia check (
    asistio is not distinct from 'si' or num_nonnulls(oferta, resultado, motivo, vendido, pagado, seguimiento) = 0),
  constraint sales_calls_venta  check (resultado is not distinct from 'cerro' or num_nonnulls(vendido, pagado) = 0),
  constraint sales_calls_motivo check (resultado is not distinct from 'no' or motivo is null),
  constraint sales_calls_pago   check (pagado <= vendido)
);

create index if not exists sales_calls_user_idx on public.sales_calls (user_id) where user_id is not null;

create table if not exists public.sales_installments (
  id          uuid primary key default gen_random_uuid(),
  call_id     uuid not null references public.sales_calls(id) on delete cascade,
  nota        text,
  monto       numeric(12,2) not null check (monto > 0),
  vence       date,
  responsable text,
  pagada_at   timestamptz
);
create index if not exists sales_installments_call_idx on public.sales_installments (call_id);

create table if not exists public.sales_contract_template (
  id    boolean primary key default true check (id),
  texto text not null
);

-- texto: hecho aquí. drive_url: el original que ya estaba en Drive. firmado null = sin dato.
create table if not exists public.sales_contracts (
  id         uuid primary key default gen_random_uuid(),
  call_id    uuid unique references public.sales_calls(id) on delete restrict,
  cliente    text not null check (btrim(cliente) <> ''),
  programa   text,
  valor      numeric(12,2) check (valor > 0),
  fecha      date,
  texto      text,
  drive_url  text unique check (drive_url like 'https://%.google.com/%'),
  firmado    boolean,
  created_at timestamptz not null default now(),
  check (num_nonnulls(texto, drive_url) > 0)
);

do $$
declare t text;
begin
  foreach t in array array['sales_campaigns','sales_calls','sales_installments','sales_programs','sales_contract_template','sales_contracts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_panel', t);
    execute format($p$create policy %I on public.%I for all to authenticated
      using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin and p.full_admin_panel))
      with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin and p.full_admin_panel))$p$,
      t || '_panel', t);
  end loop;
end $$;

-- Guarda la llamada y su cuota juntas, o ninguna. Repetir con el mismo id (se cayó
-- la red y volvieron a tocar Guardar) corrige la misma llamada, no crea otra.
-- Reparte lo que falta de una venta en cuotas mensuales. Lo ya cobrado no se toca.
create or replace function public.armar_cuotas(p_venta uuid, p_vence date, p_cuotas integer, p_responsable text)
returns void language plpgsql security invoker set search_path = public as $$
declare v_saldo numeric; v_cuota numeric;
begin
  if exists (select 1 from sales_contracts where call_id = p_venta and texto is not null) then
    raise exception 'el contrato de esta venta ya dice las cuotas';
  end if;
  -- El bloqueo evita que dos personas armen las mismas cuotas a la vez.
  select vendido - pagado into v_saldo from sales_calls where id = p_venta for update;
  select v_saldo - coalesce(sum(monto), 0) into v_saldo from sales_installments where call_id = p_venta and pagada_at is not null;
  v_cuota := trunc(v_saldo / nullif(p_cuotas, 0), 2);
  if p_vence is null or p_cuotas is null or p_cuotas not between 1 and 24 or v_cuota is null or v_cuota <= 0 then
    raise exception 'cuotas no válidas';
  end if;
  delete from sales_installments where call_id = p_venta and pagada_at is null;
  insert into sales_installments (call_id, nota, monto, vence, responsable)
  -- La última cuota lleva los centavos que sobran: las cuotas siempre suman el saldo exacto.
  select p_venta, case when p_cuotas = 1 then 'Saldo por cobrar' else format('Cuota %s de %s', i, p_cuotas) end,
    case when i < p_cuotas then v_cuota else v_saldo - v_cuota * (p_cuotas - 1) end,
    (p_vence + make_interval(months => i - 1))::date, p_responsable
  from generate_series(1, p_cuotas) i;
end $$;

create or replace function public.cerrar_llamada(
  p_id uuid, p_fecha date, p_asistio text, p_oferta boolean, p_resultado text, p_motivo text,
  p_vendido numeric, p_pagado numeric, p_seguimiento date, p_campana uuid, p_cliente text,
  p_vence date, p_responsable text, p_programa uuid, p_cuotas integer)
returns void language plpgsql security invoker set search_path = public as $$
begin
  if p_asistio is null then raise exception 'falta la asistencia'; end if;
  if p_asistio = 'si' and (p_oferta is null or p_resultado is null) then raise exception 'falta la oferta o el resultado'; end if;
  if p_resultado = 'no' and p_motivo is null then raise exception 'falta el motivo'; end if;
  if p_resultado = 'seg' and p_seguimiento is null then raise exception 'falta la fecha del seguimiento'; end if;
  if p_resultado = 'cerro' and (p_vendido is null or p_pagado is null) then raise exception 'faltan los valores'; end if;
  if p_resultado = 'cerro' and p_pagado < p_vendido and p_vence is null then raise exception 'falta la fecha de la cuota'; end if;

  insert into sales_calls as c (id, fecha, campana_id, cliente, asistio, oferta, resultado, motivo, vendido, pagado, seguimiento, cerrada_por, programa_id)
  values (p_id, p_fecha, p_campana, p_cliente, p_asistio, p_oferta, p_resultado, p_motivo, p_vendido, p_pagado, p_seguimiento, auth.uid(), case when p_resultado = 'cerro' then p_programa end)
  on conflict (id) do update set
    fecha = coalesce(c.fecha, excluded.fecha), campana_id = excluded.campana_id, cliente = excluded.cliente,
    asistio = excluded.asistio, oferta = excluded.oferta, resultado = excluded.resultado, motivo = excluded.motivo,
    vendido = excluded.vendido, pagado = excluded.pagado, seguimiento = excluded.seguimiento, cerrada_por = excluded.cerrada_por,
    programa_id = excluded.programa_id
  where c.asistio is null or c.cerrada_por = auth.uid();
  if not found then raise exception 'otra persona ya cerró esta llamada'; end if;

  if exists (select 1 from sales_installments where call_id = p_id and pagada_at is not null) then
    raise exception 'esta venta ya tiene cuotas cobradas';
  end if;
  if exists (select 1 from sales_contracts where call_id = p_id) then raise exception 'esta venta ya tiene contrato'; end if;
  delete from sales_installments where call_id = p_id;
  if p_resultado = 'cerro' and p_pagado < p_vendido then
    perform armar_cuotas(p_id, p_vence, p_cuotas, p_responsable);
  end if;
end $$;

-- p_agendada: la llamada ya estaba en la lista; vuelve a «sin dato» en vez de borrarse.
create or replace function public.deshacer_llamada(p_id uuid, p_agendada boolean, p_campana uuid, p_cliente text)
returns void language plpgsql security invoker set search_path = public as $$
begin
  if exists (select 1 from sales_installments where call_id = p_id and pagada_at is not null) then
    raise exception 'esta venta ya tiene cuotas cobradas';
  end if;
  if exists (select 1 from sales_contracts where call_id = p_id) then raise exception 'esta venta ya tiene contrato'; end if;
  if p_agendada then
    delete from sales_installments i using sales_calls c
      where i.call_id = p_id and c.id = p_id and c.cerrada_por = auth.uid();
    update sales_calls set asistio = null, oferta = null, resultado = null, motivo = null, vendido = null, pagado = null,
      seguimiento = null, cerrada_por = null, programa_id = null, campana_id = p_campana, cliente = p_cliente
      where id = p_id and cerrada_por = auth.uid();
  else
    delete from sales_calls where id = p_id and cerrada_por = auth.uid();
  end if;
  if not found then raise exception 'esa llamada no la cerraste tú'; end if;
end $$;

revoke all on function public.armar_cuotas(uuid, date, integer, text) from public, anon;
grant execute on function public.armar_cuotas(uuid, date, integer, text) to authenticated;
revoke all on function public.cerrar_llamada(uuid, date, text, boolean, text, text, numeric, numeric, date, uuid, text, date, text, uuid, integer) from public, anon;
revoke all on function public.deshacer_llamada(uuid, boolean, uuid, text) from public, anon;
grant execute on function public.cerrar_llamada(uuid, date, text, boolean, text, text, numeric, numeric, date, uuid, text, date, text, uuid, integer) to authenticated;
grant execute on function public.deshacer_llamada(uuid, boolean, uuid, text) to authenticated;
