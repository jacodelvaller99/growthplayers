-- mentor_messages nació en producción con el esquema viejo (supabase/schema.sql):
-- columna `text` y role 'mentor'. La app escribe y lee `content` y 'assistant',
-- así que NINGÚN mensaje se guardó jamás (0 filas al 2026-12-15).
-- Renombrar en la BD, y no en la app, arregla también las versiones ya instaladas:
-- sus colas offline se vacían solas al abrir. Idempotente.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'mentor_messages' and column_name = 'text')
     and not exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'mentor_messages' and column_name = 'content') then
    alter table public.mentor_messages rename column text to content;
  end if;
end $$;

alter table public.mentor_messages drop constraint if exists mentor_messages_role_check;
alter table public.mentor_messages add constraint mentor_messages_role_check
  check (role in ('user', 'assistant', 'mentor'));

notify pgrst, 'reload schema';
