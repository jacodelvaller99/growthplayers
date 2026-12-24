-- Cobros: cuántas veces se intentó cobrar cada cuota y qué pasó la última vez. Idempotente; no borra datos.
alter table public.sales_installments
  add column if not exists intentos integer not null default 0 check (intentos >= 0),
  add column if not exists ultimo_intento date,
  add column if not exists que_paso text check (que_paso in ('no_contesta', 'prometio', 'sin_dinero', 'reclamo'));
