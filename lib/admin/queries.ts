/**
 * CMI LifeFlow — Admin Supabase Queries
 *
 * `supa` is cast to `any` to bypass Supabase's generated types for
 * admin tables (access_codes extensions, user_memberships, user_course_access,
 * admin_audit_log, access_code_uses) that are not in the schema snapshot.
 *
 * Real user table: `user_progress` (not user_profiles or profiles).
 * Intelligence tables (user_events, user_intelligence, mentor_conversations):
 * gracefully return [] when not yet migrated.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
import { localDateKey } from '@/lib/utils';
import { supabase, intel, mem } from '@/lib/supabase';
import { POLARIS_MODULES } from '@/data/modules';
import type { BoardSourceClient } from '@/lib/admin/boardLogic';
import { isInternalAccount, temasHablados } from '@/lib/memoryLogic';
import { logSilentError } from '@/lib/observability';
import { TIER_ORDER } from '@/constants/subscriptions';
import {
  fetchAdminBriefing,
  fetchAdminNotes,
  fetchLatestSummaries,
  fetchMemoryProfile,
  type AdminBriefing,
  type AdminNote,
  type MemoryProfile,
  type MemorySummaryRow,
} from '@/lib/memory';
import type {
  AccessCode,
  AccessCodeUse,
  AdminUser,
  AdminUserDetail,
  AuditLogEntry,
  BiometricStats,
  DashboardKPIs,
  JournalEntry,
  LiveEvent,
  MentorConversation,
  MlOverview,
  PracticeSignal,
  ProtocolFunnel,
  RetentionStat,
  UserCourseAccess,
  UserMembership,
} from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const supa: any = supabase;

// ─── Memory OS — dossier por usuario (admin) ─────────────────────────────────────
export interface UserMemoryBundle {
  profile: MemoryProfile | null;
  summaries: MemorySummaryRow[];
  briefing: AdminBriefing | null;
  notes: AdminNote[];
}

/** Agrega el dossier de memoria de un usuario (perfil + resúmenes + briefing + notas). */
export async function fetchUserMemory(userId: string): Promise<UserMemoryBundle> {
  const [profile, summaries, briefing, notes] = await Promise.all([
    fetchMemoryProfile(userId),
    fetchLatestSummaries(userId, 8),
    fetchAdminBriefing(userId),
    fetchAdminNotes(userId),
  ]);
  return { profile, summaries, briefing, notes };
}

export interface PeriodSummary {
  user_id: string;
  source_type: string;
  source_id?: string | null;
  summary: string | null;
  key_topics: string[] | null;
  emotional_tone: string | null;
  created_at: string;
  commitments?: string[] | null;
  unresolved_questions?: string[] | null;
}

/** Resúmenes de sesión de los últimos `days` días. Si no se pudo leer, lanza: «no hay» y «no cargó» no son lo mismo. */
export async function leerResumenes(days: number, soloSesiones = false): Promise<PeriodSummary[]> {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  let q = mem.summaries()
    .select('user_id,source_type,source_id,summary,key_topics,emotional_tone,created_at,commitments,unresolved_questions')
    .gte('created_at', since);
  if (soloSesiones) q = q.in('source_type', ['plaud', 'mentorship']);
  const { data, error } = await q.order('created_at', { ascending: false }).limit(soloSesiones ? 1000 : 600);
  if (error) throw error;
  // Sesiones de Plaud de clientes sin cuenta: viven en plaud_imports (solo admin).
  // user_id = 'plaud:<nombre>' para que cuenten como clientes distintos.
  const { data: loose, error: sinLeer } = await supa.from('plaud_imports')
    .select('client_label,plaud_summary,topics,recorded_at')
    .is('matched_user_id', null).eq('kind', 'session').not('topics', 'is', null)
    .gte('recorded_at', since).limit(300);
  if (sinLeer) throw sinLeer;
  const extra: PeriodSummary[] = ((loose ?? []) as any[]).map((r) => ({
    user_id: `plaud:${r.client_label ?? 'sin nombre'}`,
    source_type: 'plaud',
    // Fuera la cabecera de Plaud (fecha, lugar, cliente): el brief solo lee el inicio.
    summary: String(r.plaud_summary ?? '').replace(/^\s*(>|#)?\s*\**(Fecha|Ubicaci[oó]n|Lugar|Cliente).*$/gim, '').trim(),
    key_topics: r.topics,
    emotional_tone: null,
    created_at: r.recorded_at,
  }));
  return [...((data ?? []) as PeriodSummary[]), ...extra];
}

export interface LoHablado {
  temas: ReturnType<typeof temasHablados>;
  /** Con la fecha en que pasó la sesión, sin el equipo ni las cuentas de prueba. */
  sesiones: PeriodSummary[];
  nombres: Record<string, string>;
  /** Equipo y cuentas de prueba. */
  internas: ReadonlySet<string>;
}

/** De qué se habla en las mentorías (un mentor solo ve las de sus clientes, por RLS). Lanza si no carga. */
export async function fetchLoHablado(): Promise<LoHablado> {
  const [resumenes, usuarios, grabadas, escritas] = await Promise.all([
    leerResumenes(365, true),
    fetchUsers(),
    // El resumen nace al aprobar la ficha, a veces semanas después: vale el día de la sesión.
    supa.from('plaud_imports').select('plaud_file_id,recorded_at,matched_user_id,kind,status,draft').not('matched_user_id', 'is', null)
      .order('recorded_at', { ascending: false }).limit(1000),
    supa.from('mentorship_sessions').select('id,session_date').order('created_at', { ascending: false }).limit(1000),
  ]);
  // Aquí se cuentan mentorías: una lectura a medias daría una cifra falsa.
  if (grabadas.error || escritas.error) throw grabadas.error ?? escritas.error;
  // Sin la lista de cuentas no se sabe cuáles son del equipo: se contarían como clientes.
  if (!usuarios.length && resumenes.length) throw new Error('usuarios sin leer');
  const fecha = new Map<string, string>([
    ...((grabadas.data ?? []) as any[]).map((g): [string, string] => [g.plaud_file_id, g.recorded_at]),
    ...((escritas.data ?? []) as any[]).map((e): [string, string] => [e.id, e.session_date]),
  ].filter(([, f]) => !!f));
  const internas = new Set(usuarios.filter(isInternalAccount).map((u) => u.id));
  // Una mentoría cuenta desde que la app la procesa, sin esperar a que aprueben la ficha.
  const sinAprobar = ((grabadas.data ?? []) as any[])
    .filter((g) => g.status === 'ready' && g.kind !== 'sale' && g.recorded_at && Array.isArray(g.draft?.key_topics))
    .map((g): PeriodSummary => ({
      user_id: g.matched_user_id, source_type: 'plaud', source_id: g.plaud_file_id, summary: g.draft.summary ?? null,
      key_topics: g.draft.key_topics, emotional_tone: null, created_at: g.recorded_at,
      commitments: g.draft.commitments, unresolved_questions: g.draft.questions,
    }));
  const sesiones = [...resumenes, ...sinAprobar].filter((r) => !internas.has(r.user_id))
    .map((r) => ({ ...r, created_at: fecha.get(r.source_id ?? '') ?? r.created_at }));
  return {
    temas: temasHablados(sesiones, internas),
    sesiones,
    internas,
    nombres: Object.fromEntries([
      ...sesiones.filter((r) => r.user_id.startsWith('plaud:')).map((r) => [r.user_id, r.user_id.slice(6)]),
      ...usuarios.map((u) => [u.id, u.name]),
    ]),
  };
}

/** Resúmenes de llamadas de venta (plaud_imports kind='sale', solo admin). Degrada a []. */
export async function fetchSaleCalls(days: number): Promise<{ summary: string; nombre: string | null }[]> {
  try {
    const since = new Date(Date.now() - days * 86_400_000).toISOString();
    const { data } = await supa.from('plaud_imports')
      .select('plaud_summary,client_label,client_email').eq('kind', 'sale').gte('recorded_at', since)
      .order('recorded_at', { ascending: false }).limit(30);
    // Una por persona, la más nueva: el mínimo de 3 cuenta personas, no llamadas repetidas.
    const vistas = new Set<string>();
    return ((data ?? []) as any[]).filter((r) => {
      const quien = r.client_email ?? r.client_label;
      if (!r.plaud_summary || (quien && vistas.has(quien))) return false;
      vistas.add(quien);
      return true;
    }).map((r) => ({ summary: String(r.plaud_summary), nombre: r.client_label ?? null }));
  } catch (e) {
    logSilentError('admin.fetchSaleCalls', e);
    return [];
  }
}

export interface MemoryDashboardRow {
  user_id: string;
  name: string;
  openLoops: number;
  summaryCount: number;
  lastSummaryAt: string | null;
  staleDays: number | null;
  churnLabel: string | null;
  topThemes: string[];
}

/**
 * Dashboard cross-client del Memory OS (admin): agrega los resúmenes recientes de
 * TODOS los usuarios (visible por RLS admin) y calcula loops abiertos, antigüedad
 * del último resumen (follow-up estancado) y temas recurrentes. Degrada a [].
 */
export async function fetchMemoryDashboard(): Promise<MemoryDashboardRow[]> {
  try {
    const { data: sums } = await mem.summaries()
      .select('user_id,unresolved_questions,key_topics,created_at')
      .order('created_at', { ascending: false })
      .limit(600);
    const rows = (sums ?? []) as Array<{
      user_id: string; unresolved_questions?: string[]; key_topics?: string[]; created_at?: string;
    }>;
    if (rows.length === 0) return [];

    const agg = new Map<string, { openLoops: number; count: number; last: string | null; themes: Map<string, number> }>();
    for (const r of rows) {
      const a = agg.get(r.user_id) ?? { openLoops: 0, count: 0, last: null, themes: new Map<string, number>() };
      a.openLoops += r.unresolved_questions?.length ?? 0;
      a.count += 1;
      if (!a.last || (r.created_at && r.created_at > a.last)) a.last = r.created_at ?? a.last;
      for (const t of r.key_topics ?? []) {
        const k = t.trim();
        if (k) a.themes.set(k, (a.themes.get(k) ?? 0) + 1);
      }
      agg.set(r.user_id, a);
    }

    const ids = [...agg.keys()];
    const nameMap: Record<string, string> = {};
    try {
      const { data: prog } = await supa.from('user_progress').select('user_id,name').in('user_id', ids);
      for (const p of (prog ?? []) as Array<{ user_id: string; name: string }>) nameMap[p.user_id] = p.name;
    } catch { /* noop */ }
    const churnMap: Record<string, string> = {};
    try {
      const { data: ints } = await intel.intelligence().select('user_id,churn_risk_label').in('user_id', ids);
      for (const r of (ints ?? []) as Array<{ user_id: string; churn_risk_label: string }>) churnMap[r.user_id] = r.churn_risk_label;
    } catch { /* noop */ }

    const now = Date.now();
    return ids.map((id) => {
      const a = agg.get(id)!;
      const staleDays = a.last ? Math.floor((now - new Date(a.last).getTime()) / 86_400_000) : null;
      const topThemes = [...a.themes.entries()].sort((x, y) => y[1] - x[1]).map(([t]) => t).slice(0, 5);
      return {
        user_id: id,
        name: nameMap[id] ?? 'Usuario',
        openLoops: a.openLoops,
        summaryCount: a.count,
        lastSummaryAt: a.last,
        staleDays,
        churnLabel: churnMap[id] ?? null,
        topThemes,
      };
    });
  } catch {
    return [];
  }
}

// ─── Dashboard KPIs ───────────────────────────────────────────────────────────

export async function fetchDashboardKPIs(): Promise<DashboardKPIs> {
  const today = localDateKey(new Date());

  // Core counts from tables that exist in prod
  const [totalRes, activeCodesRes, membRes] = await Promise.all([
    supa.from('user_progress').select('user_id', { count: 'exact', head: true }),
    supa.from('access_codes').select('id', { count: 'exact', head: true }).eq('is_active', true),
    // user_memberships may not exist yet — wrapped below
    supa.from('user_memberships').select('id', { count: 'exact', head: true }).eq('status', 'active'),
  ]);

  // Active today — use user_progress.last_checkin_date
  const { count: activeToday } = await supa
    .from('user_progress')
    .select('user_id', { count: 'exact', head: true })
    .eq('last_checkin_date', today);

  // Active last 7 days — use streak > 0 as proxy
  const { count: active7d } = await supa
    .from('user_progress')
    .select('user_id', { count: 'exact', head: true })
    .gt('streak', 0);

  // Promedio del Sovereign Score (0–1000) — métrica de TRANSFORMACIÓN, no engagement.
  // (Antes esto se mostraba mal-etiquetado como "AVG ENGAGEMENT" → el "675").
  const { data: scoreData } = await supa
    .from('user_progress')
    .select('sovereign_score');
  const scores = ((scoreData ?? []) as Array<{ sovereign_score: number }>);
  const avg_sovereign = scores.length > 0
    ? Math.round(scores.reduce((s, r) => s + (r.sovereign_score ?? 0), 0) / scores.length)
    : 0;

  // Intelligence: churn crítico + engagement REAL 0–100 (la tabla puede no existir aún).
  let critical = 0;
  let avg_engagement = 0;
  try {
    const intelligenceRes = await intel.intelligence()
      .select('churn_risk_label, engagement_score');
    const intel_data = (intelligenceRes.data ?? []) as Array<{ churn_risk_label: string; engagement_score: number | null }>;
    critical = intel_data.filter(r => r.churn_risk_label === 'critical').length;
    const engs = intel_data.map(r => r.engagement_score).filter((v): v is number => v != null);
    avg_engagement = engs.length > 0 ? Math.round(engs.reduce((a, b) => a + b, 0) / engs.length) : 0;
  } catch (_) { /* table not yet migrated */ }

  return {
    total_users:       (totalRes.count ?? 0),
    active_today:      (activeToday ?? 0),
    active_7d:         (active7d ?? 0),
    avg_engagement,
    avg_sovereign,
    critical_churn:    critical,
    total_memberships: (membRes.count ?? 0),
    active_codes:      (activeCodesRes.count ?? 0),
  };
}

// ─── Cuadro de Mando Integral — queries estratégicas ──────────────────────────

/**
 * RETENCIÓN (Estrella Polar). Proxy honesto: % de clientes con actividad reciente
 * (last_checkin_date dentro de `windowDays`) sobre el total. La curva D90 real
 * exige más histórico; esto mide retención operativa hoy. Degrada a vacío.
 */
export async function fetchRetention90d(windowDays = 14): Promise<RetentionStat> {
  const empty: RetentionStat = { cohort: 0, active: 0, rate: null, windowDays, insufficient: true };
  try {
    const { data } = await supa
      .from('user_progress')
      .select('user_id, last_checkin_date, streak');
    const rows = (data ?? []) as Array<{ last_checkin_date: string | null; streak: number | null }>;
    const cohort = rows.length;
    if (cohort === 0) return empty;

    const cutoff = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000)
      .toISOString().split('T')[0]!;
    const active = rows.filter((r) =>
      (r.last_checkin_date != null && r.last_checkin_date >= cutoff) || (r.streak ?? 0) > 0,
    ).length;

    return {
      cohort,
      active,
      rate: Math.round((active / cohort) * 100),
      windowDays,
      insufficient: cohort < 3, // base muy pequeña → no concluir
    };
  } catch (_) {
    return empty;
  }
}

/**
 * EMBUDO DEL PROTOCOLO (Producto/Aprendizaje). Por cada módulo: cuántos clientes
 * lo EMPEZARON (≥1 lección) y cuántos lo COMPLETARON (todas). Identifica el punto
 * de mayor fuga (la mayor caída de "empezaron" entre módulos consecutivos).
 */
export async function fetchProtocolFunnel(): Promise<ProtocolFunnel> {
  const empty: ProtocolFunnel = { modules: [], dropOff: null };
  try {
    const { data } = await supa
      .from('completed_lessons')
      .select('user_id, module_id, lesson_id');
    const rows = (data ?? []) as Array<{ user_id: string; module_id: string; lesson_id: string }>;

    // module_id → set de usuarios con ≥1 lección, y user → set de lecciones por módulo
    const startedByModule: Record<string, Set<string>> = {};
    const lessonsByUserModule: Record<string, Set<string>> = {}; // key `${user}:${module}`
    for (const r of rows) {
      if (!r.module_id || !r.user_id) continue;
      (startedByModule[r.module_id] ??= new Set()).add(r.user_id);
      (lessonsByUserModule[`${r.user_id}:${r.module_id}`] ??= new Set()).add(r.lesson_id);
    }

    const modules = POLARIS_MODULES
      .map((m) => {
        const totalLessons = m.lessons.length;
        const startedUsers = startedByModule[m.id] ?? new Set<string>();
        const completed = totalLessons === 0 ? 0 : Array.from(startedUsers).filter(
          (u) => (lessonsByUserModule[`${u}:${m.id}`]?.size ?? 0) >= totalLessons,
        ).length;
        return {
          moduleId: m.id,
          title: m.title,
          order: m.order,
          totalLessons,
          started: startedUsers.size,
          completed,
        };
      })
      .sort((a, b) => a.order - b.order);

    // Punto de fuga: mayor caída de "started" entre módulos consecutivos.
    let dropOff: ProtocolFunnel['dropOff'] = null;
    for (let i = 1; i < modules.length; i++) {
      const from = modules[i - 1]!.started;
      const to = modules[i]!.started;
      if (from > 0 && from - to > 0) {
        const lostPct = Math.round(((from - to) / from) * 100);
        if (!dropOff || lostPct > dropOff.lostPct) {
          dropOff = { title: modules[i]!.title, from, to, lostPct };
        }
      }
    }
    return { modules, dropOff };
  } catch (_) {
    return empty;
  }
}

/**
 * PRÁCTICAS QUE RETIENEN (Producto/Aprendizaje). Conteo de sesiones de bienestar
 * por tipo en los últimos 30 días — qué prácticas usan más los clientes. Degrada.
 */
export async function fetchPracticeSignal(): Promise<PracticeSignal> {
  const LABEL: Record<string, string> = {
    meditation: 'Meditación', breathing: 'Respiración', binaural: 'Binaurales',
    sleep: 'Sueño', journal: 'Diario', grito: 'Grito', tapping: 'Tapping',
  };
  try {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { data } = await supa
      .from('wellness_sessions')
      .select('type, completed_at')
      .gte('completed_at', since);
    const rows = (data ?? []) as Array<{ type: string | null }>;
    const counts: Record<string, number> = {};
    for (const r of rows) {
      if (!r.type) continue;
      counts[r.type] = (counts[r.type] ?? 0) + 1;
    }
    const practices = Object.entries(counts)
      .map(([type, count]) => ({ type, label: LABEL[type] ?? type, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    return { practices, total: rows.length };
  } catch (_) {
    return { practices: [], total: 0 };
  }
}

// ─── Live Events Feed ─────────────────────────────────────────────────────────

export async function fetchLiveEvents(limit = 10): Promise<LiveEvent[]> {
  try {
    const { data } = await intel.events()
      .select('id, user_id, event_type, screen, metadata, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);
    return ((data ?? []) as LiveEvent[]);
  } catch (_) {
    return []; // user_events table not yet migrated
  }
}

// ─── Users ───────────────────────────────────────────────────────────────────

export async function fetchUsers(search?: string): Promise<AdminUser[]> {
  // user_progress = tabla real de usuarios (nombre, score, racha). Su columna `tier`
  // es la ETIQUETA DE ROL editable (default 'Aprendiz'), NO el tier de suscripción.
  const { data } = await supa
    .from('user_progress')
    .select('user_id, name, tier, sovereign_score, streak, last_checkin_date, total_days')
    .order('sovereign_score', { ascending: false });
  if (!data) return [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = data as any[];
  const ids = rows.map((p: any) => p.user_id as string);

  // Enriquecimiento: el TIER REAL vive en user_memberships activas (autoritativo, igual
  // que el dossier — no en user_progress.tier), y is_admin en profiles. Degradable: si
  // una query falla, la fila cae a defaults (free / no-admin) sin romper la lista.
  const tierMap: Record<string, string> = {};
  const adminMap: Record<string, boolean> = {};
  const superMap: Record<string, boolean> = {};
  const mentorMap: Record<string, boolean> = {};
  const closers = new Set<string>();
  // El email NO está en la vista user_progress, solo en la tabla user_profiles.
  // Sin este mapa la lista lo dejaba en '' y la búsqueda por email jamás
  // encontraba nada — y el admin no podía dispararle un enlace de recuperación.
  const emailMap: Record<string, string> = {};
  if (ids.length > 0) {
    const [membRes, profRes, mailRes, closRes] = await Promise.allSettled([
      supa.from('user_memberships').select('user_id, product').eq('status', 'active').in('user_id', ids),
      intel.profiles().select('id, is_admin, is_superadmin, is_mentor').in('id', ids),
      supa.from('user_profiles').select('user_id, email').in('user_id', ids),
      supa.from('sales_closers').select('user_id').eq('solo_closer', true),
    ]);
    if (closRes.status === 'fulfilled') for (const c of (closRes.value.data ?? []) as { user_id: string }[]) closers.add(c.user_id);
    if (mailRes.status === 'fulfilled') {
      for (const u of (mailRes.value.data ?? []) as Array<{ user_id: string; email: string | null }>) {
        if (u.email) emailMap[u.user_id] = u.email;
      }
    }
    if (membRes.status === 'fulfilled') {
      for (const m of (membRes.value.data ?? []) as Array<{ user_id: string; product: string }>) {
        const t = String(m.product).replace('lifeflow_', ''); // normaliza legacy
        const prev = tierMap[m.user_id];
        // si tiene varias membresías activas, conservar el tier MÁS ALTO
        if (!prev || TIER_ORDER.indexOf(t as never) > TIER_ORDER.indexOf(prev as never)) {
          tierMap[m.user_id] = t;
        }
      }
    }
    if (profRes.status === 'fulfilled') {
      for (const p of (profRes.value.data ?? []) as Array<{ id: string; is_admin: boolean; is_superadmin: boolean; is_mentor: boolean }>) {
        adminMap[p.id] = p.is_admin === true;
        superMap[p.id] = p.is_superadmin === true;
        mentorMap[p.id] = p.is_mentor === true;
      }
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let users = rows.map((p: any) => ({
    id: p.user_id as string,
    // `user_profiles.email` solo lo escriben create-user y clickup-onboarding;
    // quien se registra solo lo deja vacío. Antes esto era un '' literal, así
    // que la búsqueda por email de más abajo nunca podía encontrar nada.
    email: emailMap[p.user_id] ?? '',
    name: (p.name as string) ?? 'Usuario',
    role: p.tier as string | undefined,                  // etiqueta de rol editable (default 'Aprendiz')
    subscription_tier: tierMap[p.user_id] ?? 'free',     // TIER REAL de la membresía activa
    sovereign_score: p.sovereign_score as number | undefined,
    streak: p.streak as number | undefined,
    is_admin: adminMap[p.user_id] ?? false,
    is_superadmin: superMap[p.user_id] ?? false,
    is_mentor: mentorMap[p.user_id] ?? false,
    is_closer: closers.has(p.user_id),
    created_at: p.last_checkin_date as string ?? '',
  }));

  if (search) {
    const s = search.toLowerCase();
    users = users.filter(u => u.name.toLowerCase().includes(s) || u.email.toLowerCase().includes(s));
  }

  return users;
}

export async function fetchUserDetail(userId: string): Promise<AdminUserDetail | null> {
  const [progressRes, membRes, courseRes, profRes, mailRes] = await Promise.all([
    supa.from('user_progress').select('*').eq('user_id', userId).single(),
    supa.from('user_memberships').select('*').eq('user_id', userId).eq('status', 'active'),
    supa.from('user_course_access').select('*').eq('user_id', userId).eq('is_active', true),
    // is_admin/is_superadmin/is_mentor viven en profiles, NO en la vista user_progress.
    intel.profiles().select('is_admin, is_superadmin, is_mentor').eq('id', userId).maybeSingle(),
    // El email tampoco está en la vista: vive en user_profiles.
    supa.from('user_profiles').select('email').eq('user_id', userId).maybeSingle(),
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const profile = progressRes.data as any;
  if (!profile) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const flags = (profRes.data as any) ?? {};

  // Intelligence data (optional, may not exist)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let int: any = null;
  try {
    const intelligenceRes = await intel.intelligence()
      .select('*').eq('user_id', userId).single();
    int = intelligenceRes.data;
  } catch (_) { /* table not yet migrated */ }

  return {
    id: userId,
    // Vacío para quien se registró solo: user_profiles.email solo lo escriben
    // create-user y clickup-onboarding (ver handoff de backfill en CLAUDE.md).
    email: ((mailRes.data as { email?: string | null } | null)?.email) ?? '',
    name: profile.name ?? 'Usuario',
    role: profile.tier,
    is_admin: flags.is_admin ?? false,
    is_superadmin: flags.is_superadmin ?? false,
    is_mentor: flags.is_mentor ?? false,
    created_at: profile.protocol_start_date ?? '',
    sovereign_score: profile.sovereign_score,
    engagement_score: int?.engagement_score,
    churn_risk: int?.churn_risk,
    churn_risk_label: int?.churn_risk_label,
    anomaly_detected: int?.anomaly_detected,
    anomaly_type: int?.anomaly_type,
    next_action: int?.next_action,
    cohort_id: int?.cohort_id,
    cohort_label: int?.cohort_label,
    affinity_binaural: int?.affinity_binaural,
    affinity_breathing: int?.affinity_breathing,
    affinity_meditation: int?.affinity_meditation,
    affinity_journaling: int?.affinity_journaling,
    affinity_lessons: int?.affinity_lessons,
    affinity_mentor: int?.affinity_mentor,
    days_since_last_act:  int?.days_since_last_act,
    biometric_readiness:  int?.biometric_readiness  ?? null,
    biometric_provider:   int?.biometric_provider   ?? null,
    biometric_hrv_ms:     int?.biometric_hrv_ms     ?? null,
    biometric_resting_hr: int?.biometric_resting_hr ?? null,
    biometric_anomaly:    int?.biometric_anomaly     ?? null,
    memberships: ((membRes.data ?? []) as UserMembership[]),
    course_access: ((courseRes.data ?? []) as UserCourseAccess[]),
  };
}

export async function fetchUserEvents(userId: string, limit = 30): Promise<LiveEvent[]> {
  try {
    const { data } = await intel.events()
      .select('id, user_id, event_type, screen, metadata, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);
    return (data ?? []) as LiveEvent[];
  } catch (_) {
    return [];
  }
}

export async function fetchUserCheckIns(userId: string) {
  const { data } = await supabase
    .from('daily_checkins')
    .select('id, date, energy, clarity, stress, sleep')
    .eq('user_id', userId)
    .order('date', { ascending: false })
    .limit(30);
  return data ?? [];
}

// ─── Mentorship (sessions + tasks) ──────────────────────────────────────────────
// Tables mentorship_sessions / mentorship_tasks (migration 20260604000000) are not
// in the generated types → use the untyped `supa` client. Returns empty on missing
// tables so the admin detail degrades gracefully before the migration is applied.

export interface AdminMentorshipSession {
  id: string;
  week: number | null;
  session_date: string | null;
  notes: string | null;
  action_plan: unknown[];
  created_at: string;
  client_id: string | null;
}

export interface AdminMentorshipTask {
  id: string;
  week: number | null;
  title: string;
  completed: boolean;
  completed_at: string | null;
}

export interface AdminMentorshipData {
  sessions: AdminMentorshipSession[];
  tasks: AdminMentorshipTask[];
}

export async function fetchUserMentorship(userId: string): Promise<AdminMentorshipData> {
  const empty: AdminMentorshipData = { sessions: [], tasks: [] };
  try {
    const [sessRes, taskRes] = await Promise.all([
      supa
        .from('mentorship_sessions')
        .select('id, week, session_date, notes, action_plan, created_at, client_id')
        .eq('user_id', userId)
        .order('session_date', { ascending: false, nullsFirst: false })
        .limit(20),
      supa
        .from('mentorship_tasks')
        .select('id, week, title, completed, completed_at')
        .eq('user_id', userId)
        .order('week', { ascending: false })
        .limit(50),
    ]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sessions = ((sessRes.data ?? []) as any[]).map((s: any) => ({
      id: s.id,
      week: s.week ?? null,
      session_date: s.session_date ?? null,
      notes: s.notes ?? null,
      action_plan: Array.isArray(s.action_plan) ? s.action_plan : [],
      created_at: s.created_at,
      client_id: s.client_id ?? null,
    })) as AdminMentorshipSession[];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const tasks = ((taskRes.data ?? []) as any[]).map((t: any) => ({
      id: t.id,
      week: t.week ?? null,
      title: t.title ?? '',
      completed: !!t.completed,
      completed_at: t.completed_at ?? null,
    })) as AdminMentorshipTask[];
    return { sessions, tasks };
  } catch (_) {
    return empty; // tables not yet migrated
  }
}

// ─── Memberships ─────────────────────────────────────────────────────────────

export async function fetchAllMemberships(statusFilter?: string): Promise<UserMembership[]> {
  try {
    const q = supa
      .from('user_memberships')
      .select('*')
      .order('activated_at', { ascending: false });
    const filtered = statusFilter ? q.eq('status', statusFilter) : q;
    const { data } = await filtered;
    const memberships = (data ?? []) as UserMembership[];

    // Enrich with user names from user_progress
    if (memberships.length > 0) {
      const userIds = [...new Set(memberships.map((m: UserMembership) => m.user_id))];
      const { data: progressData } = await supa
        .from('user_progress')
        .select('user_id, name')
        .in('user_id', userIds);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const nameMap: Record<string, string> = {};
      for (const p of (progressData ?? []) as Array<{ user_id: string; name: string }>) {
        nameMap[p.user_id] = p.name;
      }
      return memberships.map((m: UserMembership) => ({
        ...m,
        user_name: nameMap[m.user_id] ?? 'Usuario',
      }));
    }
    return memberships;
  } catch (_) {
    return [];
  }
}

export async function fetchTierCounts(): Promise<Record<string, number>> {
  try {
    // Count active memberships per product/tier
    const { data } = await supa
      .from('user_memberships')
      .select('product')
      .eq('status', 'active');
    const counts: Record<string, number> = { free: 0, premium: 0, premium_plus: 0, polaris: 0, growthplayers: 0 };
    for (const row of (data ?? []) as Array<{ product: string }>) {
      const key = row.product.replace('lifeflow_', '');
      counts[key] = (counts[key] ?? 0) + 1;
    }
    // free = total users - (all who have any active paid membership)
    const { count: totalUsers } = await supa
      .from('user_progress')
      .select('user_id', { count: 'exact', head: true });
    const paidTotal = Object.entries(counts)
      .filter(([k]) => k !== 'free')
      .reduce((s, [, v]) => s + v, 0);
    counts.free = Math.max(0, (totalUsers ?? 0) - paidTotal);
    return counts;
  } catch (_) {
    return { free: 0, premium: 0, premium_plus: 0, polaris: 0, growthplayers: 0 };
  }
}

export async function fetchUserMemberships(userId: string): Promise<UserMembership[]> {
  try {
    const { data } = await supa
      .from('user_memberships')
      .select('*')
      .eq('user_id', userId)
      .order('activated_at', { ascending: false });
    return (data ?? []) as UserMembership[];
  } catch (_) {
    return [];
  }
}

// ─── Course Access ────────────────────────────────────────────────────────────

export async function fetchCourseAccess(courseId?: string): Promise<UserCourseAccess[]> {
  try {
    const q = supa.from('user_course_access').select('*').eq('is_active', true);
    const filtered = courseId ? q.eq('course_id', courseId) : q;
    const { data } = await filtered;
    return (data ?? []) as UserCourseAccess[];
  } catch (_) {
    return [];
  }
}

// ─── Access Codes ─────────────────────────────────────────────────────────────

export async function fetchAccessCodes(): Promise<AccessCode[]> {
  const { data } = await supa
    .from('access_codes')
    .select('*')
    .order('created_at', { ascending: false });
  return (data ?? []) as AccessCode[];
}

export async function fetchCodeUses(codeId?: string): Promise<AccessCodeUse[]> {
  try {
    const q = supa
      .from('access_code_uses')
      .select('*')
      .order('used_at', { ascending: false })
      .limit(50);
    const filtered = codeId ? q.eq('code_id', codeId) : q;
    const { data } = await filtered;
    return (data ?? []) as AccessCodeUse[];
  } catch (_) {
    return [];
  }
}

// ─── Content ─────────────────────────────────────────────────────────────────

export async function fetchJournalEntries(userId?: string, limit = 30): Promise<JournalEntry[]> {
  try {
    const q = supa
      .from('journal_entries')
      .select('id, user_id, content, mood_score, entry_type, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);
    const filtered = userId ? q.eq('user_id', userId) : q;
    const { data } = await filtered;
    // Normalise: expose mood_score as mood for display components
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((data ?? []) as any[]).map((e: any) => ({ ...e, mood: e.mood_score })) as JournalEntry[];
  } catch (_) {
    return [];
  }
}

export async function fetchMentorConversations(userId?: string, limit = 50): Promise<MentorConversation[]> {
  try {
    const q = intel.conversations()
      .select('id, user_id, role, content, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);
    const filtered = userId ? q.eq('user_id', userId) : q;
    const { data } = await filtered;
    return (data ?? []) as MentorConversation[];
  } catch (_) {
    // Fall back to mentor_messages table (original schema)
    try {
      const q = supa
        .from('mentor_messages')
        .select('id, user_id, role, content, created_at')
        .order('created_at', { ascending: false })
        .limit(limit);
      const filtered = userId ? q.eq('user_id', userId) : q;
      const { data } = await filtered;
      return (data ?? []) as MentorConversation[];
    } catch (_) {
      return [];
    }
  }
}

// ─── Audit Log ───────────────────────────────────────────────────────────────

export async function fetchAuditLog(limit = 50): Promise<AuditLogEntry[]> {
  try {
    const { data } = await supa
      .from('admin_audit_log')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    return (data ?? []) as AuditLogEntry[];
  } catch (_) {
    return [];
  }
}

export async function fetchUserAuditLog(userId: string): Promise<AuditLogEntry[]> {
  try {
    const { data } = await supa
      .from('admin_audit_log')
      .select('*')
      .eq('target_id', userId)
      .order('created_at', { ascending: false })
      .limit(20);
    return (data ?? []) as AuditLogEntry[];
  } catch (_) {
    return [];
  }
}

// ─── ML Dashboard (direct DB — no Edge Function dependency) ─────────────────

export async function fetchMlOverview(): Promise<MlOverview | null> {
  try {
    const { data } = await intel.intelligence().select(
      'engagement_score, churn_risk, churn_risk_label, cohort_id, cohort_label, ' +
      'anomaly_detected, affinity_binaural, affinity_breathing, ' +
      'affinity_meditation, affinity_journaling, affinity_lessons, affinity_mentor',
    );
    if (!data || data.length === 0) return null;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = data as any[];

    const avg = (key: string) => {
      const vals = rows.map((r: any) => r[key]).filter((v: any) => v != null) as number[];
      return vals.length > 0 ? parseFloat((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : 0;
    };

    // Cohort distribution
    const cohortDist: Record<string, number> = {};
    for (const r of rows) {
      const key = (r.cohort_label ?? r.cohort_id ?? 'desconocido') as string;
      cohortDist[key] = (cohortDist[key] ?? 0) + 1;
    }

    // Churn distribution
    const churnDist: Record<string, number> = {};
    for (const r of rows) {
      const key = (r.churn_risk_label ?? 'unknown') as string;
      churnDist[key] = (churnDist[key] ?? 0) + 1;
    }

    return {
      total: rows.length,
      averages: {
        engagement_score: avg('engagement_score'),
        churn_risk:       avg('churn_risk'),
      },
      cohort_distribution: cohortDist,
      churn_distribution:  churnDist,
      active_anomalies: rows.filter((r: any) => r.anomaly_detected).length,
      avg_affinities: {
        binaural:   avg('affinity_binaural'),
        breathing:  avg('affinity_breathing'),
        meditation: avg('affinity_meditation'),
        journaling: avg('affinity_journaling'),
        lessons:    avg('affinity_lessons'),
        mentor:     avg('affinity_mentor'),
      },
    };
  } catch (_) {
    return null; // user_intelligence table not yet migrated
  }
}

export async function fetchAtRiskUsers() {
  try {
    const { data } = await intel.intelligence()
      .select('user_id, churn_risk, churn_risk_label, days_since_last_act, engagement_score, anomaly_detected')
      .in('churn_risk_label', ['high', 'critical'])
      .order('churn_risk', { ascending: false })
      .limit(50);

    if (!data) return [];

    // Enrich with user names from user_progress
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = data as any[];
    const userIds = rows.map((r: any) => r.user_id).filter(Boolean);
    if (userIds.length === 0) return rows;

    const { data: progressData } = await supabase
      .from('user_progress')
      .select('user_id, name')
      .in('user_id', userIds);

    const nameMap: Record<string, string> = {};
    for (const p of (progressData ?? []) as Array<{ user_id: string; name: string }>) {
      nameMap[p.user_id] = p.name;
    }

    return rows.map((r: any) => ({ ...r, name: nameMap[r.user_id] ?? 'Usuario' }));
  } catch (_) {
    return []; // user_intelligence table not yet migrated
  }
}

export async function fetchBiometricStats(): Promise<BiometricStats> {
  const empty: BiometricStats = { users_with_wearable: 0, avg_hrv: null, avg_recovery: null, users_with_anomaly: 0 };
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data } = await (intel.intelligence() as any)
      .select('biometric_provider, biometric_hrv_ms, biometric_readiness, biometric_anomaly')
      .not('biometric_provider', 'is', null);
    if (!data || data.length === 0) return empty;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = data as any[];
    const hrvVals = rows.map((r: any) => r.biometric_hrv_ms).filter((v: any) => v != null) as number[];
    const recVals = rows.map((r: any) => r.biometric_readiness).filter((v: any) => v != null) as number[];

    return {
      users_with_wearable: rows.length,
      avg_hrv:      hrvVals.length > 0 ? parseFloat((hrvVals.reduce((a, b) => a + b, 0) / hrvVals.length).toFixed(1)) : null,
      avg_recovery: recVals.length > 0 ? Math.round(recVals.reduce((a, b) => a + b, 0) / recVals.length) : null,
      users_with_anomaly: rows.filter((r: any) => r.biometric_anomaly != null).length,
    };
  } catch (_) { return empty; }
}

export async function recalculateUserML(userId: string) {
  return supabase.functions.invoke('calculate-intelligence', {
    body: { user_id: userId },
  });
}

export async function recalculateAllML() {
  return supabase.functions.invoke('calculate-intelligence', {
    body: { batch: 'all' },
  });
}

// ─── ACTIVIDAD COMPLETA DEL CLIENTE (cierre de gap: el coach veía solo lo que dice) ──
// El audit de 2026-06-17 reveló que el dossier admin no leía las tablas de bienestar
// (hábitos, ayuno, cuerpo, nutrición, suplementos, journal, prácticas de wellness ni
// comunidad). Aquí están las queries — todas degradan a vacío si la tabla falta o
// la RLS bloquea (la RLS de bienestar es dueño+admin via is_admin → admin pasa).

export interface UserActivityBundle {
  habits:        ClientHabit[];
  habitLogs:     ClientHabitLog[];
  fasting:       ClientFasting[];
  body:          ClientBodyMeasurement[];
  nutrition:     ClientNutritionProfile | null;
  supplements:   ClientSupplementStack[];
  journal:       ClientJournalEntry[];
  wellness:      ClientWellnessSession[];
  posts:         ClientCommunityPost[];
  reactionsGiven:number;
  dmsSent:       number;
  dmLastActivity:string | null;
}

export interface ClientHabit {
  id: string; name: string; category: string | null; streak: number;
  best_streak: number; is_active: boolean; created_at: string;
}
export interface ClientHabitLog {
  habit_id: string; date: string; completed: boolean; notes: string | null;
}
export interface ClientFasting {
  id: string; type: string; target_hours: number; started_at: string;
  ended_at: string | null; completed: boolean; actual_hours: number | null; notes: string | null;
}
export interface ClientBodyMeasurement {
  id: string; weight_kg: number; height_cm: number | null; bmi: number | null;
  measured_at: string; notes: string | null;
}
export interface ClientNutritionProfile {
  diet_type: string; restrictions: string[] | null; allergies: string[] | null;
  goals: string[] | null; daily_cal_goal: number | null; updated_at: string;
}
export interface ClientSupplementStack {
  id: string; name: string; goal: string | null;
  supplements: Record<string, unknown>[] | null; is_active: boolean; created_at: string;
}
export interface ClientJournalEntry {
  id: string; title?: string | null; content: string; entry_type: string | null;
  mood_score: number | null; created_at: string;
}
export interface ClientWellnessSession {
  id: string; type: string; session_name: string | null;
  duration_seconds: number; completed_at: string;
}
export interface ClientCommunityPost {
  id: string; content: string; type: string | null;
  likes_count: number; is_pinned: boolean; created_at: string;
}

async function safeSelect<T>(
  table: string, cols: string, build: (q: ReturnType<typeof supa.from>) => unknown, fallback: T,
): Promise<T> {
  try {
    const q = supa.from(table).select(cols);
    const res = await (build(q) as Promise<{ data: T | null; error: unknown }>);
    if (res.error) logSilentError('admin.' + table, res.error);
    return (res.data ?? fallback) as T;
  } catch { return fallback; }
}

export async function fetchUserActivityBundle(userId: string): Promise<UserActivityBundle> {
  if (!userId) return emptyBundle();
  const [
    habits, habitLogs, fasting, body, nutrition, supplements,
    journal, wellness, posts, reactionsGiven, dmsSent, dmLast,
  ] = await Promise.all([
    safeSelect<ClientHabit[]>('habits',
      'id,name,category,streak,best_streak,is_active,created_at',
      (q) => q.eq('user_id', userId).order('is_active', { ascending: false }).order('created_at', { ascending: false }),
      [] as ClientHabit[]),
    safeSelect<ClientHabitLog[]>('habit_logs',
      'habit_id,date,completed,notes',
      (q) => q.eq('user_id', userId).order('date', { ascending: false }).limit(120),
      [] as ClientHabitLog[]),
    safeSelect<ClientFasting[]>('fasting_sessions',
      'id,type,target_hours,started_at,ended_at,completed,actual_hours,notes',
      (q) => q.eq('user_id', userId).order('started_at', { ascending: false }).limit(20),
      [] as ClientFasting[]),
    safeSelect<ClientBodyMeasurement[]>('body_measurements',
      'id,weight_kg,height_cm,bmi,measured_at,notes',
      (q) => q.eq('user_id', userId).order('measured_at', { ascending: false }).limit(30),
      [] as ClientBodyMeasurement[]),
    (async () => {
      try {
        const { data, error } = await supa.from('nutrition_profiles')
          .select('diet_type,restrictions,allergies,goals,daily_cal_goal,goal,calories,updated_at')
          .eq('user_id', userId).maybeSingle();
        if (error) logSilentError('admin.nutrition_profiles', error);
        // La app guarda `goal`/`calories`; las filas viejas traen `goals`/`daily_cal_goal`.
        return (data ? {
          ...data,
          goals: data.goal ? [data.goal] : data.goals,
          daily_cal_goal: data.calories ?? data.daily_cal_goal,
        } : null) as ClientNutritionProfile | null;
      } catch { return null; }
    })(),
    safeSelect<ClientSupplementStack[]>('supplement_stacks',
      'id,name,goal,supplements,is_active,created_at',
      (q) => q.eq('user_id', userId).order('is_active', { ascending: false }).order('created_at', { ascending: false }),
      [] as ClientSupplementStack[]),
    safeSelect<ClientJournalEntry[]>('journal_entries',
      'id,title,content,entry_type,mood_score,created_at',
      (q) => q.eq('user_id', userId).order('created_at', { ascending: false }).limit(25),
      [] as ClientJournalEntry[]),
    safeSelect<ClientWellnessSession[]>('wellness_sessions',
      'id,type,session_name,duration_seconds,completed_at',
      (q) => q.eq('user_id', userId).order('completed_at', { ascending: false }).limit(30),
      [] as ClientWellnessSession[]),
    safeSelect<ClientCommunityPost[]>('community_posts',
      'id,content,type,likes_count,is_pinned,created_at',
      (q) => q.eq('user_id', userId).order('created_at', { ascending: false }).limit(20),
      [] as ClientCommunityPost[]),
    // count de reacciones que el cliente DIO (engagement con peers)
    (async () => {
      try {
        const { count } = await supa.from('community_reactions')
          .select('id', { count: 'exact', head: true }).eq('user_id', userId);
        return (count ?? 0) as number;
      } catch { return 0; }
    })(),
    // DMs ENVIADOS (sin exponer contenido — solo señal de actividad)
    (async () => {
      try {
        const { count } = await supa.from('direct_messages')
          .select('id', { count: 'exact', head: true }).eq('sender_id', userId);
        return (count ?? 0) as number;
      } catch { return 0; }
    })(),
    // última actividad de DM (envío o recepción) — fecha solamente
    (async () => {
      try {
        const { data } = await supa.from('direct_messages')
          .select('created_at').or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
          .order('created_at', { ascending: false }).limit(1).maybeSingle();
        return ((data as { created_at?: string } | null)?.created_at ?? null) as string | null;
      } catch { return null; }
    })(),
  ]);

  return {
    habits, habitLogs, fasting, body, nutrition, supplements,
    journal, wellness, posts, reactionsGiven, dmsSent, dmLastActivity: dmLast,
  };
}

function emptyBundle(): UserActivityBundle {
  return {
    habits: [], habitLogs: [], fasting: [], body: [], nutrition: null, supplements: [],
    journal: [], wellness: [], posts: [], reactionsGiven: 0, dmsSent: 0, dmLastActivity: null,
  };
}

// ─── Search users ─────────────────────────────────────────────────────────────

export async function searchUsers(query: string): Promise<AdminUser[]> {
  const { data } = await supa
    .from('user_progress')
    .select('user_id, name, tier, sovereign_score')
    .ilike('name', `%${query}%`)
    .limit(20);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((data ?? []) as any[]).map((p: any) => ({
    id: p.user_id,
    email: '',
    name: p.name ?? 'Usuario',
    role: p.tier,
    sovereign_score: p.sovereign_score,
    is_admin: false,
    created_at: '',
  }));
}

/**
 * Un solo usuario por id — para preseleccionar en modales que reciben deep-links
 * (ej. /admin/membresias?userId=… desde el dossier "CAMBIAR TIER" / "ACTIVAR MEMBRESÍA").
 * Mismo shape/tabla que searchUsers (user_progress). Degradable: null si no existe o falla.
 */
export async function fetchUserById(id: string): Promise<AdminUser | null> {
  const { data } = await supa
    .from('user_progress')
    .select('user_id, name, tier, sovereign_score')
    .eq('user_id', id)
    .maybeSingle();
  if (!data) return null;
  const p = data as Record<string, unknown>;

  // Tier REAL = membresía activa más alta (igual que fetchUsers), NO user_progress.tier
  // (que es la etiqueta de rol editable, default 'Aprendiz'). Así el badge del usuario
  // preseleccionado coincide con el "TIER ACTUAL" que el dossier acaba de mostrar.
  let subscriptionTier = 'free';
  const { data: memb } = await supa
    .from('user_memberships')
    .select('product')
    .eq('user_id', id)
    .eq('status', 'active');
  for (const m of (memb ?? []) as { product: string }[]) {
    const t = String(m.product).replace('lifeflow_', ''); // normaliza legacy
    if (TIER_ORDER.indexOf(t as never) > TIER_ORDER.indexOf(subscriptionTier as never)) {
      subscriptionTier = t;
    }
  }

  return {
    id: p.user_id as string,
    email: '',
    name: (p.name as string) ?? 'Usuario',
    role: p.tier as string | undefined,            // etiqueta de rol editable
    subscription_tier: subscriptionTier,           // TIER REAL de la membresía activa
    sovereign_score: p.sovereign_score as number | undefined,
    is_admin: false,
    created_at: '',
  };
}

// ─── Mentor Assignments (Focus Desk) ────────────────────────────────────────
// Tabla mentor_assignments (migración 20260821000000) no está en los tipos
// generados → `supa` sin tipar, degrada a vacío si la migración no está aplicada.

export interface MentorAssignment {
  user_id: string;
  mentor_id: string;
  assigned_by: string | null;
  assigned_at: string;
}

export async function fetchMentorAssignments(): Promise<MentorAssignment[]> {
  try {
    const { data } = await supa
      .from('mentor_assignments')
      .select('user_id, mentor_id, assigned_by, assigned_at');
    return (data ?? []) as MentorAssignment[];
  } catch {
    return []; // tabla aún no migrada / RLS
  }
}

export interface MentorInfo {
  id: string;
  name: string;
}

/**
 * Nombres de clientes por id — el roster de un mentor restringido.
 *
 * Un mentor no-admin no puede usar fetchUsers() (roster org-wide, RLS se lo
 * deja casi vacío); esta consulta chica lee user_progress, donde la policy
 * `mentor_read_own_clients_user_profiles` (migración 20260822) le muestra
 * exactamente sus clientes asignados. Sin esto, buildDesk no tenía cómo
 * resolver el nombre de un cliente asignado que aún no tiene mentor_tasks.
 */
/** Tablero de mentorías: admin → todos los clientes; mentor → los suyos. RPC
 * mentor_board() (migración 20261030010000). Sin la migración, lista vacía. */
export async function fetchMentorBoard(): Promise<BoardSourceClient[]> {
  try {
    const { data, error } = await supa.rpc('mentor_board');
    if (error) { logSilentError('fetchMentorBoard', error); return []; }
    return (data ?? []) as BoardSourceClient[];
  } catch (e) {
    logSilentError('fetchMentorBoard', e);
    return [];
  }
}

export async function fetchClientNames(ids: string[]): Promise<{ user_id: string; name: string }[]> {
  if (ids.length === 0) return [];
  try {
    const { data } = await supa.from('user_progress').select('user_id, name').in('user_id', ids);
    return ((data ?? []) as { user_id: string; name: string }[]);
  } catch {
    return [];
  }
}

/** Mentores = admins actuales. Nombres vía user_progress (mismo patrón que fetchExecutionDashboard). */
export async function fetchMentorsList(): Promise<MentorInfo[]> {
  try {
    // Elegibles: admins (mentorean de paso) O mentores dedicados (is_mentor,
    // sin is_admin — el rango restringido).
    const { data: profs } = await intel.profiles().select('id').or('is_admin.eq.true,is_mentor.eq.true');
    const ids = ((profs ?? []) as Array<{ id: string }>).map((p) => p.id);
    if (ids.length === 0) return [];
    const nameMap: Record<string, string> = {};
    try {
      const { data: prog } = await supa.from('user_progress').select('user_id,name').in('user_id', ids);
      for (const p of (prog ?? []) as Array<{ user_id: string; name: string }>) nameMap[p.user_id] = p.name;
    } catch { /* noop */ }
    return ids.map((id) => ({ id, name: nameMap[id] ?? 'Mentor' }));
  } catch {
    return [];
  }
}

/** Cuántas publicaciones reportadas esperan una decisión. Sin permiso o sin red: 0. */
export async function countPendingReports(): Promise<number> {
  try {
    const { count } = await supa.from('community_reports')
      .select('id', { count: 'exact', head: true }).eq('status', 'open');
    return count ?? 0;
  } catch {
    return 0;
  }
}
