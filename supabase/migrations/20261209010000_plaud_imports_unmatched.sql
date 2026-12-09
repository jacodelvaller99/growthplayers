-- Sesiones de Plaud de clientes que aún no tienen cuenta: viven en plaud_imports
-- (solo admin) con sus temas fijos, para que Semana las cuente sin inventar usuarios.
-- client_label = nombre como aparece en la grabación; kind = 'session' | 'sale'.
alter table public.plaud_imports
  add column if not exists topics jsonb,
  add column if not exists client_label text,
  add column if not exists kind text not null default 'session';
