-- Seguimientos: una llamada que quedó en «volver a llamar» o «reservó» la puede cerrar cualquiera del panel
-- completo, y al deshacer vuelve a como estaba. Más dos reglas de datos. Idempotente; no borra datos.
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
  where c.asistio is null or c.cerrada_por = auth.uid() or c.resultado in ('seg', 'reserva');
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

drop function if exists public.deshacer_llamada(uuid, boolean, uuid, text);
create or replace function public.deshacer_llamada(p_id uuid, p_agendada boolean, p_campana uuid, p_cliente text,
  p_oferta boolean default null, p_resultado text default null, p_seguimiento date default null)
returns void language plpgsql security invoker set search_path = public as $$
begin
  if exists (select 1 from sales_installments where call_id = p_id and pagada_at is not null) then
    raise exception 'esta venta ya tiene cuotas cobradas';
  end if;
  if exists (select 1 from sales_contracts where call_id = p_id) then raise exception 'esta venta ya tiene contrato'; end if;
  if p_resultado not in ('seg', 'reserva') then raise exception 'solo se vuelve a un seguimiento o una reserva'; end if;
  if p_agendada then
    delete from sales_installments i using sales_calls c
      where i.call_id = p_id and c.id = p_id and c.cerrada_por = auth.uid();
    update sales_calls set asistio = case when p_resultado is not null then 'si' end, oferta = p_oferta, resultado = p_resultado,
      motivo = null, vendido = null, pagado = null, seguimiento = p_seguimiento, cerrada_por = null, programa_id = null, campana_id = p_campana, cliente = p_cliente
      where id = p_id and cerrada_por = auth.uid();
  else
    delete from sales_calls where id = p_id and cerrada_por = auth.uid();
  end if;
  if not found then raise exception 'esa llamada no la cerraste tú'; end if;
end $$;
revoke all on function public.deshacer_llamada(uuid, boolean, uuid, text, boolean, text, date) from public, anon;
grant execute on function public.deshacer_llamada(uuid, boolean, uuid, text, boolean, text, date) to authenticated;

-- «NaN» pasaba todas las reglas de dinero: para Postgres es mayor que cualquier número.
alter table public.sales_calls drop constraint if exists sales_calls_numeros;
alter table public.sales_calls add constraint sales_calls_numeros check (vendido <> 'NaN' and pagado <> 'NaN');
alter table public.sales_installments drop constraint if exists sales_installments_numeros;
alter table public.sales_installments add constraint sales_installments_numeros check (monto <> 'NaN');

-- El enlace de un contrato tiene que ser de verdad de Google.
alter table public.sales_contracts drop constraint if exists sales_contracts_drive_url_check;
alter table public.sales_contracts add constraint sales_contracts_drive_url_check
  check (drive_url ~ '^https://(docs|drive)\.google\.com/');
