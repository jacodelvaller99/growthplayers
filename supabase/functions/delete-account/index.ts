/**
 * delete-account — Supabase Edge Function
 *
 * Permanently deletes all data for the authenticated user, then removes
 * the auth.users entry. Called from the GDPR "Eliminar cuenta" flow in
 * the mobile app.
 *
 * Auth: requires a valid user JWT in Authorization header.
 * No body params needed — user is identified by their own JWT.
 */
import { adminSupabase, json, corsHeaders } from '../_shared/supabase.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders() });
  }

  // ── Auth: must be a valid user JWT ────────────────────────────────────────────
  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Unauthorized' }, 401);

  const { data: userData, error: authError } = await adminSupabase.auth.getUser(token);
  if (authError || !userData.user) return json({ error: 'Unauthorized' }, 401);

  // Modo staff: body { target_user_id } borra a OTRO usuario. Un SuperAdmin a
  // cualquiera; un mentor solo a sus clientes asignados. Nunca a otro miembro
  // del staff (evita borrar un admin por error).
  let userId = userData.user.id;
  const body = await req.json().catch(() => ({}));
  const target = typeof body?.target_user_id === 'string' ? body.target_user_id : '';
  if (target && target !== userId) {
    const { data: caller } = await adminSupabase
      .from('profiles').select('is_superadmin, is_mentor').eq('id', userId).maybeSingle();
    let allowed = caller?.is_superadmin === true;
    if (!allowed && caller?.is_mentor) {
      const { data: assigned } = await adminSupabase
        .from('mentor_assignments').select('user_id')
        .eq('user_id', target).eq('mentor_id', userId).maybeSingle();
      allowed = !!assigned;
    }
    if (!allowed) return json({ error: 'Solo puedes eliminar a tus propios clientes.' }, 403);
    const { data: victim } = await adminSupabase
      .from('profiles').select('is_admin, is_superadmin, is_mentor').eq('id', target).maybeSingle();
    if (victim?.is_admin || victim?.is_superadmin || victim?.is_mentor) {
      return json({ error: 'No se puede eliminar a un miembro del equipo. Quítale el rol primero.' }, 403);
    }
    console.log(`[delete-account] ${userId} elimina a ${target}`);
    userId = target;
  }

  try {
    // ── Step 0: Revocar tokens wearable ante los PROVEEDORES ─────────────────
    // Antes los tokens simplemente desaparecían de la BD quedando VÁLIDOS en
    // Oura/WHOOP/Strava/Polar/Terra. Best-effort (allSettled): un proveedor
    // caído no puede bloquear el derecho de supresión — el purgado local de
    // abajo corre igual. Bloque duplicado a conciencia de sync-wearables /
    // wearable-aggregator: las edge functions no comparten módulos de negocio.
    try {
      // select('*') a propósito: provider_user_id llega con la migración del
      // circuit breaker — una lista explícita rompería el select entero si la
      // columna aún no existe, y con ella TODA la revocación.
      const { data: conns } = await adminSupabase
        .from('wearable_connections')
        .select('*')
        .eq('user_id', userId);
      const TERRA_DEV_ID  = Deno.env.get('TERRA_DEV_ID') ?? '';
      const TERRA_API_KEY = Deno.env.get('TERRA_API_KEY') ?? '';
      await Promise.allSettled((conns ?? []).map((c: any) => {
        switch (c.provider) {
          case 'oura':
            return fetch(`https://api.ouraring.com/oauth/revoke?access_token=${encodeURIComponent(c.access_token)}`, { method: 'POST' });
          case 'whoop':
            return fetch('https://api.prod.whoop.com/developer/v1/user/access', {
              method: 'DELETE', headers: { Authorization: `Bearer ${c.access_token}` },
            });
          case 'strava':
            return fetch('https://www.strava.com/oauth/deauthorize', {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({ access_token: c.access_token }),
            });
          case 'polar':
            return c.provider_user_id
              ? fetch(`https://www.polaraccesslink.com/v3/users/${c.provider_user_id}`, {
                  method: 'DELETE', headers: { Authorization: `Bearer ${c.access_token}` },
                })
              : Promise.resolve();
          case 'aggregator':
            return c.aggregator_user_id && TERRA_DEV_ID
              ? fetch(`https://api.tryterra.co/v2/auth/deauthenticateUser?user_id=${encodeURIComponent(c.aggregator_user_id)}`, {
                  method: 'DELETE', headers: { 'dev-id': TERRA_DEV_ID, 'x-api-key': TERRA_API_KEY },
                })
              : Promise.resolve();
          default:
            return Promise.resolve();
        }
      }));
    } catch (e) {
      console.error('[delete-account] revocación upstream de wearables:', e);
    }

    // ── Step 1: Delete all user data in parallel ─────────────────────────────
    // Borrado EXPLÍCITO de toda tabla con datos del usuario (derecho de supresión /
    // GDPR Art. 17). Aunque casi todas tienen ON DELETE CASCADE sobre auth.users,
    // las borramos a mano como defensa en profundidad: si en prod hubiera drift de
    // schema (un FK sin CASCADE), igual no queda PII. allSettled tolera no-ops.
    await Promise.allSettled([
      adminSupabase.from('sales_closers').delete().eq('user_id', userId),
      // Puertas y Avalon
      adminSupabase.from('access_door_people').delete().eq('user_id', userId),
      adminSupabase.from('access_door_requests').delete().eq('user_id', userId),
      adminSupabase.from('avalon_miembros').delete().eq('user_id', userId),
      adminSupabase.from('avalon_victorias').delete().eq('user_id', userId),
      // Core loop + lecciones
      adminSupabase.from('mentor_messages').delete().eq('user_id', userId),
      adminSupabase.from('mentor_conversations').delete().eq('user_id', userId),
      adminSupabase.from('mentor_threads').delete().eq('user_id', userId),
      adminSupabase.from('mentor_memories').delete().eq('user_id', userId),
      adminSupabase.from('daily_checkins').delete().eq('user_id', userId),
      adminSupabase.from('check_ins').delete().eq('user_id', userId),
      adminSupabase.from('north_stars').delete().eq('user_id', userId),
      adminSupabase.from('completed_lessons').delete().eq('user_id', userId),
      adminSupabase.from('lesson_tasks').delete().eq('user_id', userId),
      adminSupabase.from('weekly_sessions').delete().eq('user_id', userId),
      // Bienestar + journaling
      adminSupabase.from('wellness_sessions').delete().eq('user_id', userId),
      adminSupabase.from('journal_entries').delete().eq('user_id', userId),
      // Hábitos / salud / nutrición
      adminSupabase.from('habits').delete().eq('user_id', userId),
      adminSupabase.from('habit_logs').delete().eq('user_id', userId),
      adminSupabase.from('fasting_sessions').delete().eq('user_id', userId),
      adminSupabase.from('nutrition_profiles').delete().eq('user_id', userId),
      adminSupabase.from('supplement_stacks').delete().eq('user_id', userId),
      adminSupabase.from('body_measurements').delete().eq('user_id', userId),
      // Wearables / biometría (incluye agregador universal + eventos del webhook)
      adminSupabase.from('wearable_connections').delete().eq('user_id', userId),
      adminSupabase.from('wearable_daily').delete().eq('user_id', userId),
      adminSupabase.from('wearable_timeseries').delete().eq('user_id', userId),
      adminSupabase.from('wearable_webhook_events').delete().eq('user_id', userId),
      adminSupabase.from('video_progress').delete().eq('user_id', userId),
      adminSupabase.from('biometric_insights').delete().eq('user_id', userId),
      // Internista educativo — PHI (exámenes, valores de lab, conversación)
      adminSupabase.from('medical_exams').delete().eq('user_id', userId),
      adminSupabase.from('medical_lab_values').delete().eq('user_id', userId),
      adminSupabase.from('internist_sessions').delete().eq('user_id', userId),
      // Mentoría (sesiones + tareas)
      adminSupabase.from('mentorship_sessions').delete().eq('user_id', userId),
      adminSupabase.from('mentorship_tasks').delete().eq('user_id', userId),
      // Plaud: el import guarda el transcript crudo de la sesión del cliente.
      adminSupabase.from('plaud_imports').delete().eq('matched_user_id', userId),
      // Memory OS (perfil vivo, resúmenes, briefings/notas admin sobre el usuario)
      adminSupabase.from('user_memory_profile').delete().eq('user_id', userId),
      adminSupabase.from('memory_summaries').delete().eq('user_id', userId),
      adminSupabase.from('admin_briefings').delete().eq('user_id', userId),
      adminSupabase.from('admin_notes').delete().eq('user_id', userId),
      adminSupabase.from('mentor_session_digests').delete().eq('user_id', userId),
      // Mentor Execution OS (tareas normalizadas + reviews/scores/cola)
      adminSupabase.from('mentor_tasks').delete().eq('user_id', userId),
      adminSupabase.from('mentor_task_reviews').delete().eq('user_id', userId),
      adminSupabase.from('mentor_client_scores').delete().eq('user_id', userId),
      adminSupabase.from('mentor_intervention_queue').delete().eq('user_id', userId),
      // Comunidad (UGC)
      adminSupabase.from('community_posts').delete().eq('user_id', userId),
      adminSupabase.from('community_reactions').delete().eq('user_id', userId),
      adminSupabase.from('community_reports').delete().eq('reporter_id', userId),
      // El Círculo (espacios, eventos, conexiones, comentarios) — defensa en
      // profundidad sobre los ON DELETE CASCADE de la migración 20260702.
      adminSupabase.from('post_comments').delete().eq('user_id', userId),
      adminSupabase.from('event_rsvps').delete().eq('user_id', userId),
      adminSupabase.from('user_connections').delete().eq('requester_id', userId),
      adminSupabase.from('user_connections').delete().eq('addressee_id', userId),
      adminSupabase.from('space_members').delete().eq('user_id', userId),
      adminSupabase.from('community_events').delete().eq('created_by', userId),
      adminSupabase.from('community_spaces').delete().eq('created_by', userId),
      // Bloqueos (como bloqueador y como bloqueado) + mensajes directos (enviados y recibidos)
      adminSupabase.from('user_blocks').delete().eq('blocker_id', userId),
      adminSupabase.from('user_blocks').delete().eq('blocked_id', userId),
      adminSupabase.from('direct_messages').delete().eq('sender_id', userId),
      adminSupabase.from('direct_messages').delete().eq('recipient_id', userId),
      adminSupabase.from('direct_message_reactions').delete().eq('user_id', userId),
      // Inteligencia / analytics / notificaciones
      adminSupabase.from('user_intelligence').delete().eq('user_id', userId),
      adminSupabase.from('user_events').delete().eq('user_id', userId),
      adminSupabase.from('smart_notifications').delete().eq('user_id', userId),
      // Acceso / membresías
      adminSupabase.from('user_course_access').delete().eq('user_id', userId),
      adminSupabase.from('user_memberships').delete().eq('user_id', userId),
      adminSupabase.from('access_code_uses').delete().eq('user_id', userId),
      adminSupabase.from('org_members').delete().eq('user_id', userId),
      // Perfiles (al final: otras tablas referencian profiles(id))
      adminSupabase.from('user_profiles').delete().eq('user_id', userId),
      // profiles table uses id = auth.uid()
      adminSupabase.from('profiles').delete().eq('id', userId),
    ]);

    // ── Step 1.bis: Purga de Storage PHI (exámenes médicos) ──────────────────
    // Storage NO cascadea desde auth.users — borramos a mano los objetos del
    // bucket privado medical-exams bajo la carpeta <user_id>/.
    // Igual con las fotos de la comunidad (bucket community-media, carpeta <user_id>/).
    for (const bucket of ['medical-exams', 'community-media', 'mentorship-audio']) {
      try {
        const { data: files } = await adminSupabase.storage
          .from(bucket)
          .list(userId, { limit: 1000 });
        if (files && files.length > 0) {
          const paths = files.map((f: { name: string }) => `${userId}/${f.name}`);
          await adminSupabase.storage.from(bucket).remove(paths);
        }
      } catch (e) {
        console.error(`[delete-account] ${bucket} storage purge:`, e);
      }
    }

    // Contraseña que dejó el equipo (Vault) — no debe sobrevivir a la cuenta.
    await adminSupabase.rpc('temp_pw_clear', { p_user: userId }).then(() => {}, () => {});

    // ── Step 2: Delete auth.users entry ──────────────────────────────────────
    const { error: deleteError } = await adminSupabase.auth.admin.deleteUser(userId);
    if (deleteError) throw new Error(deleteError.message);

    console.log(`[delete-account] Deleted user ${userId}`);
    return json({ ok: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[delete-account]', msg);
    return json({ error: msg }, 500);
  }
});
