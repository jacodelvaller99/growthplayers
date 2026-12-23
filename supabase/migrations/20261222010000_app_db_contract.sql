-- La app y la base no coincidían: varias pantallas decían «guardado» y la base
-- rechazaba la escritura. Se arregla en la base, y no solo en la app, para que
-- sirva también a las versiones ya instaladas. Solo suma; no borra ni cambia
-- ningún dato. Idempotente.

begin;

-- 1) Memoria de Norman: había SELECT pero ningún permiso de INSERT (0 filas).
drop policy if exists own_memories_insert on public.mentor_memories;
create policy own_memories_insert on public.mentor_memories for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- 2) Repetir una lección: el upsert necesita UPDATE cuando la fila ya existe.
drop policy if exists completed_lessons_update_own on public.completed_lessons;
create policy completed_lessons_update_own on public.completed_lessons for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- 3) Marcar como vista una notificación propia.
drop policy if exists smart_notifications_update_own on public.smart_notifications;
create policy smart_notifications_update_own on public.smart_notifications for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- 4) Nutrición: la app guarda una meta y unas calorías que no tenían columna.
alter table public.nutrition_profiles add column if not exists goal text;
alter table public.nutrition_profiles add column if not exists calories integer;

-- 5) Suplementos: una fila por persona y objetivo (la tabla estaba vacía).
alter table public.supplement_stacks add column if not exists stack text[];
alter table public.supplement_stacks add column if not exists updated_at timestamptz default now();
alter table public.supplement_stacks alter column name set default 'Suplementos';
create unique index if not exists supplement_stacks_user_goal_key on public.supplement_stacks (user_id, goal);

-- 6) Me gusta: el upsert de las versiones instaladas apunta a estas tres columnas.
create unique index if not exists community_reactions_post_user_type_key
  on public.community_reactions (post_id, user_id, type);

-- 7) Fotos en comunidad (partes 1 y 2 de 20261105020000_community_photos.sql, nunca aplicada).
alter table public.community_posts add column if not exists image_url text;
alter table public.community_posts drop constraint if exists community_posts_image_url_check;
alter table public.community_posts add constraint community_posts_image_url_check
  check (image_url is null or image_url like 'https://bizbbtiyftfjufxinwsu.supabase.co/storage/v1/object/public/community-media/%');
alter table public.community_posts drop constraint if exists community_posts_content_check;
alter table public.community_posts add constraint community_posts_content_check
  check (length(content) > 2 or (image_url is not null and length(content) <= 2000));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('community-media', 'community-media', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
drop policy if exists community_media_insert_own on storage.objects;
create policy community_media_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'community-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists community_media_delete_own on storage.objects;
create policy community_media_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'community-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;

notify pgrst, 'reload schema';