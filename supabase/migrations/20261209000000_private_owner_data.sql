-- Datos privados del dueño: lo de una cuenta marcada `private_from_staff` solo lo
-- ve esa cuenta. Ni otros admins ni mentores, aunque sus policies de admin lo
-- permitan: una policy RESTRICTIVE se suma con AND a todas las demás.
-- El service role (edge functions) no pasa por RLS y sigue funcionando.
-- La identidad (nombre en listas) sigue visible; lo oculto es el contenido.
-- user_id se compara como texto: alguna tabla vieja lo guarda como text.
-- Idempotente.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS private_from_staff boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.is_private_user(target text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT private_from_staff FROM public.profiles WHERE id::text = target), false);
$$;
REVOKE ALL ON FUNCTION public.is_private_user(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_private_user(text) TO authenticated;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'admin_briefings','admin_notes','biometric_insights','body_measurements','check_ins',
    'coaching_events','completed_lessons','confrontation_dismissals','daily_checkins',
    'fasting_sessions','habit_logs','habits','internist_sessions','journal_entries',
    'lesson_tasks','medical_exams','medical_lab_values','memory_summaries',
    'mentor_client_scores','mentor_conversations','mentor_intervention_queue',
    'mentor_memories','mentor_messages','mentor_session_digests','mentor_task_reviews',
    'mentor_tasks','mentor_threads','mentorship_sessions','mentorship_tasks','north_stars',
    'nutrition_profiles','smart_notifications','supplement_stacks','user_events',
    'user_intelligence','video_progress','wearable_connections','wearable_daily',
    'wearable_timeseries','weekly_sessions','wellness_sessions'
  ] LOOP
    IF to_regclass('public.' || t) IS NULL THEN CONTINUE; END IF;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS private_owner_only ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY private_owner_only ON public.%I AS RESTRICTIVE FOR ALL TO authenticated '
      'USING (user_id::text = (SELECT auth.uid())::text OR NOT public.is_private_user(user_id::text))', t);
  END LOOP;
END $$;

-- El dueño (Juan Jacobo).
UPDATE public.profiles SET private_from_staff = true WHERE id = '2ecdb025-0bbd-4291-8f3f-404f36f87d19';

-- Solo un superadmin (o el SQL Editor) puede cambiar la marca: sin esto un
-- cliente podría ocultarse de su propio mentor.
CREATE OR REPLACE FUNCTION public.guard_private_from_staff()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.private_from_staff IS DISTINCT FROM OLD.private_from_staff
     AND auth.uid() IS NOT NULL
     AND NOT COALESCE((SELECT is_superadmin FROM public.profiles WHERE id = auth.uid()), false) THEN
    NEW.private_from_staff := OLD.private_from_staff;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_private_from_staff ON public.profiles;
CREATE TRIGGER trg_guard_private_from_staff BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_private_from_staff();
