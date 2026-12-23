import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Platform } from 'react-native';

import { ACTIVE_MODULE } from '@/data/modules';
import { LESSON_TASKS } from '@/data/tasks';
import { supabase, db } from '@/lib/supabase';
import { calcProtocolDay, computeStreak, dayKeyOf, localDateKey } from '@/lib/utils';
import { LECTURAS_PROMEDIO } from '@/lib/protocolSnapshot';
import { conPendientes, enqueueWrite, initOfflineFlush, pendientesDe } from '@/lib/offlineQueue';
import { checkCriticalSchema } from '@/lib/schemaHealth';
import { resolveEntitlement } from '@/lib/subscription';
import { isLifeFlowOnlyAccount } from '@/lib/accountScopeLogic';
import { loadAiConsent, resetAiConsent } from '@/lib/aiConsent';
import { logSilentError } from '@/lib/observability';
import { readLocal, readLocalSync, removeLocal, writeLocal } from '@/storage/local';
import { initRevenueCat, checkSubscription } from '@/services/revenuecat';
import { useWellnessStore } from '@/store/wellnessStore';
import { fueCompleta, unirPracticas } from '@/lib/practicaLogic';
import type { CheckIn, LessonTask, LifeFlowState, MentorMessage, NorthStar, UserProfile, WellnessSession } from '@/types/lifeflow';
import type { BodyZone } from '@/lib/bodyMapLogic';
import { parseBodyPoints, type BodyPoint } from '@/lib/bodyPointLogic';

// ─── Local cache key ──────────────────────────────────────────────────────────
const STATE_KEY = 'state';

// ─── Outbox de mensajes (insert no-idempotente → idempotente vía client_id) ───
// Se auto-ajusta: si la columna client_id aún no existe (migración pendiente),
// cae al insert simple actual sin romper. Post-migración usa upsert-on-client_id
// (entrega exactamente-una-vez); offline/fallo encola para replay idempotente.
let _clientIdColMissing = false;

function isMissingClientIdColumn(err: unknown): boolean {
  const msg = ((err as Error)?.message ?? '').toLowerCase();
  // 42703 undefined_column · 42P10 no unique/exclusion constraint matching ON CONFLICT
  return msg.includes('client_id') || msg.includes('on conflict') ||
    msg.includes('42703') || msg.includes('42p10');
}

// ─── Degradación de `daily_checkins.zones` (migración 20260804000000) ────────
// Mismo contrato que `_clientIdColMissing`: si la columna no está, el check-in
// se guarda SIN ella en vez de perderse entero.
let _zonesColMissing = false;

function isMissingZonesColumn(err: unknown): boolean {
  const e = err as { message?: string; code?: string } | null;
  const msg = (e?.message ?? '').toLowerCase();
  // PGRST204 = PostgREST no encontró la columna en su caché de esquema.
  return msg.includes('zones') && (
    e?.code === 'PGRST204' || msg.includes('pgrst204') || msg.includes('column') || msg.includes('columna')
  );
}

// Coordenadas exactas del cuerpo (migración 20260810000000). Es independiente
// de `zones`: cada columna puede faltar mientras se despliega la migración.
let _bodyPointsColMissing = false;

function isMissingBodyPointsColumn(err: unknown): boolean {
  const e = err as { message?: string; code?: string } | null;
  const msg = (e?.message ?? '').toLowerCase();
  return msg.includes('body_points') && (
    e?.code === 'PGRST204' || msg.includes('pgrst204') || msg.includes('column') || msg.includes('columna')
  );
}

async function persistMentorMessages(
  uid: string,
  userMsg: MentorMessage,
  mentorMsg: MentorMessage,
): Promise<void> {
  const base = [
    { user_id: uid, role: 'user' as const,      content: userMsg.text,   created_at: userMsg.createdAt },
    { user_id: uid, role: 'assistant' as const, content: mentorMsg.text, created_at: mentorMsg.createdAt },
  ];
  const withCid = [
    { ...base[0], client_id: userMsg.id },
    { ...base[1], client_id: mentorMsg.id },
  ];
  const msgs = () => (supabase as unknown as { from: (t: string) => any }).from('mentor_messages');
  const enqueueBoth = async () => {
    await enqueueWrite({ table: 'mentor_messages', payload: withCid[0], onConflict: 'user_id,client_id' });
    await enqueueWrite({ table: 'mentor_messages', payload: withCid[1], onConflict: 'user_id,client_id' });
  };

  if (!_clientIdColMissing) {
    try {
      const { error } = await msgs().upsert(withCid, { onConflict: 'user_id,client_id' });
      if (error) throw error;
      return; // exactamente-una-vez (columna client_id presente)
    } catch (e) {
      if (isMissingClientIdColumn(e)) {
        _clientIdColMissing = true; // pre-migración → insert simple desde ahora
      } else {
        await enqueueBoth(); // sin red u otro fallo → outbox idempotente
        return;
      }
    }
  }
  // Camino pre-migración: insert simple (comportamiento actual, sin client_id).
  try {
    const { error } = await msgs().insert(base);
    if (error) throw error;
  } catch (e) {
    console.warn('[Supabase] addMentorMessages (encolado para reintento):', e);
    await enqueueBoth();
  }
}

// ─── Outbox de sesiones de bienestar (mismo patrón, ver migración 20260803000000) ─
let _wellnessClientIdColMissing = false;

async function persistWellnessSession(
  uid: string,
  row: Record<string, unknown>,
  clientId: string,
): Promise<void> {
  const withCid = { ...row, client_id: clientId };
  const sessions = () => (supabase as unknown as { from: (t: string) => any }).from('wellness_sessions');
  const enqueue = () => enqueueWrite({ table: 'wellness_sessions', payload: withCid, onConflict: 'user_id,client_id' });

  if (!_wellnessClientIdColMissing) {
    try {
      const { error } = await sessions().upsert(withCid, { onConflict: 'user_id,client_id' });
      if (error) throw error;
      return; // exactamente-una-vez (columna client_id presente)
    } catch (e) {
      if (isMissingClientIdColumn(e)) {
        _wellnessClientIdColMissing = true; // pre-migración → insert simple desde ahora
      } else {
        await enqueue(); // sin red u otro fallo → outbox idempotente
        return;
      }
    }
  }
  // Camino pre-migración: insert simple (comportamiento actual, sin client_id).
  try {
    const { error } = await sessions().insert(row);
    if (error) throw error;
  } catch (e) {
    console.warn('[Supabase] saveWellnessSession (encolado para reintento):', e);
    await enqueue();
  }
}

// ─── Default values ──────────────────────────────────────────────────────────
// VACÍOS a propósito. Antes venían rellenos ("Juan Carlos — Empresario" + un
// Norte inventado) y el onboarding sembraba sus inputs desde aquí: el usuario
// podía completar todo el flujo sin escribir una sola palabra propia, y la
// ficción se persistía como si fuera su declaración. Peor: la condición que
// persistía el obstáculo (painPoint) exigía `!purpose.trim()` — con el default
// relleno era siempre false y el dolor del usuario se descartaba SIEMPRE.
// El camino del héroe no puede empezar con la identidad de otro.
// Los textos ejemplares viven ahora como `placeholder` en el onboarding.
const defaultNorth: NorthStar = {
  purpose: '',
  identity: '',
  nonNegotiables: [],
  dailyReminder: '',
};

// Fixed epoch used in defaultState to ensure SSG output matches client hydration.
// Dynamic new Date() at module level differs between build time and runtime → React #418.
const DEFAULT_EPOCH = '2024-01-01T00:00:00.000Z';

const defaultState: LifeFlowState = {
  onboardingCompleted: false,
  protocolStartDate: DEFAULT_EPOCH,
  activeProgramId: 'protocolo-soberano',
  activeModuleId: ACTIVE_MODULE.id,
  profile: { name: '', role: '' },
  northStar: defaultNorth,
  checkIns: [],
  mentorMessages: [
    {
      id: 'seed-mentor',
      role: 'mentor',
      text: 'Estoy leyendo tu protocolo. Haz check-in y te devuelvo una instrucción operativa para hoy.',
      createdAt: DEFAULT_EPOCH,
    },
  ],
  completedLessons: [],
  completedTasks: {},
  wellnessSessions: [],
  subscriptionTier: 'free',
  subscriptionExpiresAt: null,
};

// ─── Context type ─────────────────────────────────────────────────────────────
type LifeFlowContextValue = {
  state: LifeFlowState;
  isLoaded: boolean;
  isAuthenticated: boolean;
  isSubscribed: boolean;
  protocolDay: number;
  /** Authenticated Supabase user ID — null when anonymous or unauthenticated */
  userId: string | null;
  /** Cuenta solo de LifeFlow (proyecto Supabase compartido) → no entra a Polaris.
   *  null = verificando; false sin sesión o ante cualquier error (falla abierto). */
  isLifeFlowOnly: boolean | null;
  latestCheckIn: CheckIn | null;
  todayCheckIn: CheckIn | null;
  averages: { energy: number; clarity: number; stress: number; sleep: number };
  completeOnboarding: (payload: {
    profile: UserProfile;
    northStar: NorthStar;
    activeProgramId: string;
    /** El obstáculo declarado en el umbral — el punto de partida del héroe.
     *  Antes se capturaba y se descartaba; ahora siembra la historia de origen. */
    painPoint?: string;
  }) => Promise<void>;
  updateProfile: (profile: UserProfile) => Promise<void>;
  updateNorthStar: (northStar: NorthStar) => Promise<void>;
  /** Resultado honesto del guardado: 'synced' (en Supabase), 'queued' (sin red,
   *  encolado para reintento) o 'local' (sin sesión — solo dispositivo). */
  saveCheckIn: (checkIn: Omit<CheckIn, 'id' | 'date'>) => Promise<'synced' | 'queued' | 'local'>;
  sendMentorMessage: (text: string) => Promise<void>;
  addMentorMessages: (userMsg: MentorMessage, mentorMsg: MentorMessage) => Promise<void>;
  saveLessonTask: (lessonId: string, responses: Record<string, string>) => Promise<void>;
  markLessonComplete: (lessonId: string) => Promise<void>;
  saveWellnessSession: (session: WellnessSession) => Promise<void>;
  /** Load older mentor messages from Supabase (pagination). Returns true if more exist. */
  loadMoreMentorMessages: (currentCount: number) => Promise<boolean>;
  /** GDPR: permanently delete all user data and the auth account. */
  deleteAccount: () => Promise<void>;
  /** GDPR: export all user data as a JSON string. */
  exportData: () => Promise<string>;
  resetOnboarding: () => Promise<void>;
  clearData: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Re-reads subscription_tier from DB and syncs local state + localStorage. */
  refreshTier: () => Promise<void>;
};

const LifeFlowContext = createContext<LifeFlowContextValue | null>(null);

// ─── Pure helpers ─────────────────────────────────────────────────────────────

function average(items: number[]) {
  if (!items.length) return 0;
  return Math.round(items.reduce((s, n) => s + n, 0) / items.length);
}

// El día es el día local de la persona (ver dayKeyOf en lib/utils).
const isSameDay = (a: string, b: Date) => dayKeyOf(a) === localDateKey(b);

// ─── Mentor IA (keyword-based fallback) ──────────────────────────────────────
function mentorReply(text: string, state: LifeFlowState, latest: CheckIn | null): string {
  const lower = text.toLowerCase();
  const energy  = latest?.energy  ?? 6;
  const clarity = latest?.clarity ?? 6;
  const stress  = latest?.stress  ?? 5;

  if (lower.includes('norte'))
    return `Tu norte hoy: ${state.northStar.purpose} — Traducción operativa: una acción visible, una conversación pendiente y cero fuga de atención.`;
  if (lower.includes('practica'))
    return stress >= 7
      ? 'Práctica: 6 minutos de respiración nasal, luego escribe la decisión que estás evitando.'
      : 'Práctica: bloque de 45 minutos con una sola salida medible. Al terminar registra fricción, energía y siguiente movimiento.';
  if (lower.includes('ordena') || lower.includes('dia'))
    return `Orden del día: 1) Check-in completo. 2) Lección activa del módulo ${ACTIVE_MODULE.order}. 3) Bloque mercader profundo. 4) Cierre con evidencia.`;
  if (energy <= 5)
    return 'Tu sistema está bajo de energía. Reduce amplitud: una prioridad, recuperación activa y una decisión cerrada.';
  if (clarity <= 5)
    return 'La claridad está baja. Escribe tres opciones, elimina dos y ejecuta la que tenga mayor retorno con menor fricción.';
  return 'Estado útil para ejecución. Mantente en modo mercader: protege atención, convierte tiempo en avance visible.';
}

// ─── Migrate persisted state → ensure all fields exist ───────────────────────
function migrateState(loaded: Partial<LifeFlowState>): LifeFlowState {
  return {
    ...defaultState,
    ...loaded,
    completedLessons:      loaded.completedLessons      ?? [],
    completedTasks:        loaded.completedTasks        ?? {},
    checkIns:              loaded.checkIns              ?? [],
    mentorMessages:        loaded.mentorMessages        ?? defaultState.mentorMessages,
    wellnessSessions:      loaded.wellnessSessions      ?? [],
    subscriptionTier:      loaded.subscriptionTier      ?? 'free',
    subscriptionExpiresAt: loaded.subscriptionExpiresAt ?? null,
  };
}

// ─── Load all user data from Supabase ────────────────────────────────────────
/**
 * null = la persona aún no tiene perfil. Si una lectura FALLA, lanza: tomar un
 * error por «vacío» borraba de la pantalla (y del equipo) todo su historial.
 */
async function loadUserData(uid: string): Promise<LifeFlowState | null> {
  // La cola se lee ANTES que la base: lo que suba entretanto ya vendrá de la base.
  const cola = await pendientesDe(uid);
  const [perfilR, checkInsR, tareasR, leccionesR, mensajesR, practicasR] = await Promise.all([
    db.profiles().select('*').eq('user_id', uid).single(),
    db.checkins().select('*').eq('user_id', uid).order('date', { ascending: false }).limit(120),
    db.tasks().select('*').eq('user_id', uid),
    db.completed().select('*').eq('user_id', uid),
    // Los 50 MÁS RECIENTES (desc + reverse al mapear); asc+limit devolvería los 50 más viejos.
    db.messages().select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(50),
    db.wellness().select('*').eq('user_id', uid).order('completed_at', { ascending: false }).limit(500),
  ]);
  for (const r of [perfilR, checkInsR, tareasR, leccionesR, mensajesR, practicasR]) {
    if (r.error && r.error.code !== 'PGRST116') throw r.error; // PGRST116 = sin fila
  }

  const profile        = conPendientes(perfilR.data ? [perfilR.data] : [], cola, 'user_profiles')[0];
  const checkIns       = conPendientes(checkInsR.data ?? [], cola, 'daily_checkins')
    .sort((a, b) => b.date.localeCompare(a.date));
  const lessonTaskRows = conPendientes(tareasR.data ?? [], cola, 'lesson_tasks');
  const completedRows  = conPendientes(leccionesR.data ?? [], cola, 'completed_lessons');
  const mentorRows     = conPendientes(mensajesR.data ?? [], cola, 'mentor_messages')
    .sort((a, b) => Date.parse(b.created_at ?? '') - Date.parse(a.created_at ?? ''));
  const wellnessRows   = conPendientes(practicasR.data ?? [], cola, 'wellness_sessions');

  if (!profile) return null;

  const checkInsMapped: CheckIn[] = (checkIns ?? []).map((c) => ({
    id:         c.id,
    date:       c.date,
    energy:     c.energy    ?? 5,
    clarity:    c.clarity   ?? 5,
    stress:     c.stress    ?? 5,
    sleep:      c.sleep     ?? 5,
    systemNeed: c.system_need ?? '',
    // Las zonas se guardaban y no se volvían a leer: al recargar la app
    // desaparecían, así que el patrón que Norman debe citar ("cuarta vez esta
    // semana en la mandíbula") solo existía dentro de la sesión que lo escribió.
    zones:      (c.zones as BodyZone[] | null) ?? undefined,
    bodyPoints: parseBodyPoints(c.body_points as BodyPoint[] | null),
  }));

  // Rebuild completedTasks from DB rows
  const completedTasks: Record<string, LessonTask> = {};
  for (const row of (lessonTaskRows ?? [])) {
    const template = LESSON_TASKS[row.lesson_id];
    if (template) {
      completedTasks[row.lesson_id] = {
        ...template,
        completedAt: row.completed_at ?? undefined,
        responses:   (row.responses as Record<string, string>) ?? {},
      };
    }
  }

  const completedLessons = (completedRows ?? []).map((r) => r.lesson_id);

  const mentorMessages: MentorMessage[] =
    (mentorRows ?? []).length > 0
      ? (mentorRows ?? []).map((m) => ({
          id:        m.id,
          // Supabase stores 'assistant', local state uses 'mentor'
          role:      (m.role === 'assistant' ? 'mentor' : m.role) as 'mentor' | 'user',
          text:      m.content,
          createdAt: m.created_at ?? new Date().toISOString(),
        })).reverse() // llegaron desc (más nuevos primero) → cronológico para la UI
      : defaultState.mentorMessages;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const wellnessSessions: WellnessSession[] = (wellnessRows ?? []).map((w: any) => ({
    id:              w.client_id ?? w.id,
    type:            w.type as WellnessSession['type'],
    sessionName:     w.session_name,
    durationSeconds: w.duration_seconds,
    completedAt:     w.completed_at,
    metadata:        w.metadata ?? {},
  }));

  const result: LifeFlowState = {
    onboardingCompleted: true, // if profile exists, onboarding was completed
    protocolStartDate:   profile.protocol_start_date
      ? new Date(profile.protocol_start_date).toISOString()
      : new Date().toISOString(),
    activeProgramId: 'protocolo-soberano',
    activeModuleId:  ACTIVE_MODULE.id,
    profile: {
      name: profile.name ?? defaultState.profile.name,
      // `role` viaja a DB desde 20260801000000_hero_umbral.sql; antes se
      // descartaba por diseño y lo que el usuario tecleaba se perdía en el
      // primer refresh. Fallback '' si la columna aún no existe en prod.
      role: (profile as { role?: string | null }).role ?? defaultState.profile.role,
    },
    northStar: {
      purpose:         profile.purpose        ?? defaultNorth.purpose,
      identity:        profile.identity       ?? defaultNorth.identity,
      nonNegotiables:  profile.non_negotiables ?? defaultNorth.nonNegotiables,
      dailyReminder:   profile.daily_reminder ?? defaultNorth.dailyReminder,
    },
    checkIns:              checkInsMapped,
    mentorMessages,
    completedLessons,
    completedTasks,
    wellnessSessions,
    subscriptionTier:      'free',
    subscriptionExpiresAt: null,
  };

  // Load subscription tier from profiles (auth-linked table)
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: authProfile } = await (supabase as any)
      .from('profiles')
      .select('subscription_tier, subscription_expires_at')
      .eq('id', uid)
      .single();
    if (authProfile) {
      result.subscriptionTier      = authProfile.subscription_tier      ?? 'free';
      result.subscriptionExpiresAt = authProfile.subscription_expires_at ?? null;
    }
  } catch { /* profiles.subscription_tier not yet migrated — ignore */ }

  return result;
}

/** Sin copia local no hay nada honesto que mostrar: se insiste hasta poder leer. */
async function loadUserDataInsistiendo(uid: string, sigue: () => boolean): Promise<LifeFlowState | null> {
  for (let espera = 1000; ; espera = Math.min(espera * 2, 10_000)) {
    try {
      return await loadUserData(uid);
    } catch (e) {
      logSilentError('lifeflow.cargar', e);
      if (!sigue()) return null;
      await new Promise((r) => setTimeout(r, espera));
    }
  }
}

// ─── ¿Cuenta solo de LifeFlow? (regla en lib/accountScopeLogic.ts) ───────────
// Todas son lecturas propias permitidas por RLS. Cualquier error → false.
async function fetchIsLifeFlowOnly(uid: string): Promise<boolean> {
  try {
    const sb = supabase as any;
    const [prof, up, enr, coach, auth] = await Promise.all([
      sb.from('profiles')
        .select('is_admin, is_mentor, is_superadmin, clickup_task_id, subscription_tier, lf_onboarded_at, lf_terms_accepted_at, role')
        .eq('id', uid).maybeSingle(),
      sb.from('user_profiles').select('user_id', { count: 'exact', head: true }).eq('user_id', uid),
      sb.from('lf_enrollments').select('user_id', { count: 'exact', head: true }).eq('user_id', uid),
      sb.from('lf_coach_assignments').select('member_id', { count: 'exact', head: true }).eq('member_id', uid),
      supabase.auth.getSession(),
    ]);
    const authUser = auth.data.session?.user;
    if (prof.error || up.error || !prof.data) return false;
    const p = prof.data;
    return isLifeFlowOnlyAccount({
      hasPolarisProfile: (up.count ?? 0) > 0,
      isAdmin:           !!p.is_admin,
      isMentor:          !!p.is_mentor,
      isSuperadmin:      !!p.is_superadmin,
      clickupTaskId:     p.clickup_task_id ?? null,
      subscriptionTier:  p.subscription_tier ?? null,
      lfOnboardedAt:     p.lf_onboarded_at ?? null,
      lfTermsAcceptedAt: p.lf_terms_accepted_at ?? null,
      role:              p.role ?? null,
      hasLifeFlowData:   (enr.count ?? 0) > 0 || (coach.count ?? 0) > 0,
      createdByLifeFlow: authUser?.app_metadata?.app === 'lifeflow' || authUser?.user_metadata?.app === 'lifeflow',
    });
  } catch (e) {
    logSilentError('accountScope.fetch', e);
    return false;
  }
}

// ─── Migrate local storage → Supabase (first sync) ───────────────────────────
async function migrateLocalToSupabase(uid: string, s: LifeFlowState) {
  try {
    await db.profiles().upsert({
      user_id:             uid,
      name:                s.profile.name,
      protocol_start_date: dayKeyOf(s.protocolStartDate),
      purpose:             s.northStar.purpose,
      identity:            s.northStar.identity,
      non_negotiables:     s.northStar.nonNegotiables,
      daily_reminder:      s.northStar.dailyReminder,
    }, { onConflict: 'user_id' }).throwOnError();
  } catch (e) {
    console.warn('[Supabase migrate profile]', e);
  }

  for (const c of s.checkIns) {
    try {
      await db.checkins().upsert(
        {
          user_id:     uid,
          date:        dayKeyOf(c.date),
          energy:      c.energy,
          clarity:     c.clarity,
          stress:      c.stress,
          sleep:       c.sleep,
          system_need: c.systemNeed,
        },
        { onConflict: 'user_id,date' },
      ).throwOnError();
    } catch (e) {
      console.warn('[Supabase migrate checkin]', e);
    }
  }
}

// ─── Provider ─────────────────────────────────────────────────────────────────
// Dev bypass: if SUPABASE_URL is placeholder, sign in anonymously
const SUPABASE_URL_VALUE = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const IS_PLACEHOLDER_URL = SUPABASE_URL_VALUE.includes('your-project') || !SUPABASE_URL_VALUE;

// ─── Sync init from localStorage (web only, SPA mode — no SSR) ───────────────
// With output:"spa" there is no server pre-render, so reading localStorage here
// is safe and gives instant state on mount (no hydration mismatch possible).
// En iPhone/Android lee el archivo local síncrono: quien ya usó la app la ve al instante
// y los datos se refrescan detrás (antes esperaba la red en CADA apertura).
function getInitialState(): LifeFlowState {
  try {
    const cached = readLocalSync<Partial<LifeFlowState>>(STATE_KEY);
    if (cached) return migrateState(cached);
  } catch { /* ignore parse errors */ }
  return defaultState;
}

export function LifeFlowProvider({ children }: { children: ReactNode }) {
  const [state, setState]                 = useState<LifeFlowState>(getInitialState);
  const [isLoaded, setIsLoaded]           = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  // rcActive: recibo de RevenueCat. isSubscribed se DERIVA reconciliando el recibo
  // con el tier de la DB + expiración (un tier vencido no da acceso). Resuelve el
  // split-brain RC↔DB y exige expiresAt > now.
  const [rcActive, setRcActive]           = useState(false);
  // uidRef: lectura síncrona dentro de callbacks/async (evita closures stale).
  // userId (estado): lo que se expone por contexto → reactivo, fuerza re-render
  // en los consumidores cuando cambia el usuario (login/logout).
  const uidRef = useRef<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const applyUid = (uid: string | null) => {
    uidRef.current = uid;
    setUserId(uid);
    // Permiso de IA de terceros: se carga con la sesión y se cierra con ella, así
    // el siguiente usuario de este dispositivo parte sin permiso.
    if (uid) void loadAiConsent(uid); else resetAiConsent();
  };

  // Veredicto LifeFlow-only atado al uid que lo produjo: si el uid cambió y el
  // veredicto aún no llega, es null (verificando) — nunca el del usuario anterior.
  const [scope, setScope] = useState<{ uid: string; lfOnly: boolean } | null>(null);
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    fetchIsLifeFlowOnly(userId).then((lfOnly) => { if (alive) setScope({ uid: userId, lfOnly }); });
    return () => { alive = false; };
  }, [userId]);
  const isLifeFlowOnly = !userId ? false : scope?.uid === userId ? scope.lfOnly : null;

  // ── Outbox offline ───────────────────────────────────────────────────────────
  // Reintenta escrituras idempotentes del core-loop (check-in, lecciones) que
  // fallaron sin red: una vez al abrir la app y cada vez que vuelve la conexión.
  useEffect(() => initOfflineFlush(), []);

  // ── Init ─────────────────────────────────────────────────────────────────────
  useEffect(() => {
    let mounted = true;
    let tierChannel: ReturnType<typeof supabase.channel> | null = null;

    // ── Background refresh: runs after UI is visible, never blocks render ──────
    async function backgroundRefresh(uid: string) {
      const [remote] = await Promise.all([
        loadUserData(uid),
        (async () => {
          try {
            await initRevenueCat();
            const subscribed = await checkSubscription();
            if (mounted) setRcActive(subscribed);
          } catch { /* ignore */ }
        })(),
      ]);
      if (remote && mounted) {
        setState((prev) => {
          const next = { ...remote };
          // Anti-pisoteo: si la nube volvió SIN historial de chat (0 filas →
          // seed default) pero el estado local tiene una conversación real,
          // consérvala — el outbox aún no pudo subirla y reemplazarla aquí la
          // borraría también de localStorage (pérdida definitiva del lado UI).
          const remoteIsSeed = remote.mentorMessages.length === 1 && remote.mentorMessages[0]?.id === 'seed-mentor';
          const prevHasReal  = prev.mentorMessages.some((m) => m.id !== 'seed-mentor');
          if (remoteIsSeed && prevHasReal) next.mentorMessages = prev.mentorMessages;
          next.wellnessSessions = unirPracticas(remote.wellnessSessions, prev.wellnessSessions, Date.now());
          // Lo que la persona cambió mientras esto cargaba es más nuevo que la respuesta.
          const conservar = <K extends keyof LifeFlowState>(k: K) => { if (prev[k] !== state[k]) next[k] = prev[k]; };
          (['checkIns', 'completedLessons', 'completedTasks', 'mentorMessages', 'northStar', 'profile', 'protocolStartDate'] as const).forEach(conservar);
          writeLocal(STATE_KEY, next);
          return next;
        });
      }
    }

    async function init() {
      const { data: { session } } = await supabase.auth.getSession();
      let uid = session?.user?.id ?? null;

      // Dev bypass: sign in anonymously SOLO en desarrollo y solo si la URL de
      // Supabase es placeholder. El gate `__DEV__` garantiza que un build de
      // producción mal configurado (env faltante → IS_PLACEHOLDER_URL true) NUNCA
      // meta a un usuario con sesión anónima sin credenciales; fallaría visible.
      if (!uid && IS_PLACEHOLDER_URL && __DEV__) {
        const { data, error } = await supabase.auth.signInAnonymously();
        if (!error && data.user) uid = data.user.id;
      }

      if (uid) {
        applyUid(uid);
        if (mounted) setIsAuthenticated(true);

        // Healthcheck de schema (fire-and-forget): si falta una migración crítica,
        // deja rastro en vez de degradar en silencio. No bloquea el arranque.
        void checkCriticalSchema();

        // Realtime: reflect tier changes from DB instantly (must be set up after uid is known)
        tierChannel = supabase
          .channel(`profile-tier-${uid}`)
          .on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${uid}` },
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (payload: any) => {
              if (!mounted) return;
              const newTier    = payload.new?.subscription_tier;
              const newExpires = payload.new?.subscription_expires_at ?? null;
              if (newTier) {
                setState((prev) => {
                  const next = { ...prev, subscriptionTier: newTier, subscriptionExpiresAt: newExpires };
                  writeLocal(STATE_KEY, next);
                  return next;
                });
              }
            },
          )
          .subscribe();

        // ── PHASE 1: instant load when cached state exists ─────────────────
        // getInitialState() already read localStorage synchronously (SPA mode,
        // no SSR — safe to read localStorage in useState initializer).
        // If the user completed onboarding before, show the UI immediately
        // and refresh all data in the background.
        if (state.onboardingCompleted) {
          if (mounted) setIsLoaded(true);
          backgroundRefresh(uid).catch((e) => logSilentError('lifeflow.refrescar', e));
          return;
        }

        // ── PHASE 1 (no cache): run RevenueCat + data fetch in parallel ────
        const [remote] = await Promise.all([
          loadUserDataInsistiendo(uid, () => mounted),
          (async () => {
            try {
              await initRevenueCat();
              const subscribed = await checkSubscription();
              if (mounted) setRcActive(subscribed);
            } catch { /* ignore */ }
          })(),
        ]);

        if (remote) {
          if (mounted) {
            setState(remote);
            writeLocal(STATE_KEY, remote);
          }
          if (mounted) setIsLoaded(true);
          return;
        }

        const local = await readLocal<LifeFlowState>(STATE_KEY);
        if (local) {
          const safe = migrateState(local);
          if (mounted) setState(safe);
          migrateLocalToSupabase(uid, safe).catch(console.error);
        }
      } else {
        // Not authenticated — load local data if available
        const local = await readLocal<LifeFlowState>(STATE_KEY);
        if (local && mounted) setState(migrateState(local));
        if (mounted) setIsAuthenticated(false);
      }

      if (mounted) setIsLoaded(true);
    }

    init().catch(async (err) => {
      console.error('[LifeFlow] init error:', err);
      const local = await readLocal<LifeFlowState>(STATE_KEY);
      if (local && mounted) setState(migrateState(local));
      if (mounted) setIsLoaded(true);
    });

    // Listen for auth state changes (sign in / sign out from auth screen)
    // NUNCA async ni con await: supabase espera a este aviso con el candado de la
    // sesión tomado, y toda consulta espera ese candado. Con la sesión vencida
    // (~1 h) los dos se esperaban para siempre: la app abría y ni leía ni guardaba.
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!mounted) return;
        const uid = session?.user?.id ?? null;
        setIsAuthenticated(!!uid);

        if (uid && uid !== uidRef.current) {
          applyUid(uid);
          const sigue = () => mounted && uidRef.current === uid;
          setTimeout(() => {
            void loadUserDataInsistiendo(uid, sigue).then((remote) => {
              if (!remote || !sigue()) return;
              setState(remote);
              writeLocal(STATE_KEY, remote);
            });
          }, 0);
        }
        if (!uid) {
          applyUid(null);
        }
      },
    );

    return () => {
      mounted = false;
      subscription.unsubscribe();
      tierChannel?.unsubscribe();
    };
  }, []);

  // ── persist ──────────────────────────────────────────────────────────────────
  const persist = useCallback(async (next: LifeFlowState) => {
    setState(next);
    await writeLocal(STATE_KEY, next);
  }, []);

  // ── Computed values ──────────────────────────────────────────────────────────
  const latestCheckIn = useMemo(() => state.checkIns[0] ?? null, [state.checkIns]);

  const todayCheckIn = useMemo(
    () => state.checkIns.find((c) => isSameDay(c.date, new Date())) ?? null,
    [state.checkIns],
  );

  const protocolDay = useMemo(
    () => calcProtocolDay(state.protocolStartDate),
    [state.protocolStartDate],
  );

  const averages = useMemo(
    () => {
      const ultimas = state.checkIns.slice(0, LECTURAS_PROMEDIO);
      return {
        energy:  average(ultimas.map((c) => c.energy)),
        clarity: average(ultimas.map((c) => c.clarity)),
        stress:  average(ultimas.map((c) => c.stress)),
        sleep:   average(ultimas.map((c) => c.sleep)),
      };
    },
    [state.checkIns],
  );

  // ── Actions ──────────────────────────────────────────────────────────────────

  const completeOnboarding = useCallback(
    async (payload: {
      profile: UserProfile;
      northStar: NorthStar;
      activeProgramId: string;
      painPoint?: string;
    }) => {
      const now = new Date().toISOString();
      const next: LifeFlowState = {
        ...state,
        onboardingCompleted: true,
        protocolStartDate:   now,
        // El obstáculo entra al perfil, no solo a la memoria de Norman: el
        // Umbral se lo cita de vuelta al cruzar.
        profile:             { ...payload.profile, painPoint: payload.painPoint?.trim() || undefined },
        northStar:           payload.northStar,
        activeProgramId:     payload.activeProgramId,
      };
      await persist(next);

      const uid = uidRef.current;
      if (!uid) return;

      const perfil: Record<string, unknown> = {
        user_id:             uid,
        name:                payload.profile.name,
        role:                payload.profile.role || null,
        protocol_start_date: dayKeyOf(now),
        purpose:             payload.northStar.purpose,
        identity:            payload.northStar.identity,
        non_negotiables:     payload.northStar.nonNegotiables,
        daily_reminder:      payload.northStar.dailyReminder,
      };
      try {
        // El email se guarda aquí porque `user_profiles.email` solo lo escribían
        // create-user y clickup-onboarding: quien se registraba solo dejaba la
        // columna vacía, y el panel de admin no podía ni buscarlo por correo ni
        // reenviarle un enlace de contraseña. getSession lee de almacenamiento
        // local, no hace red.
        const { data: sess } = await supabase.auth.getSession();
        if (sess.session?.user?.email) perfil.email = sess.session.user.email;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error } = await (db.profiles() as any).upsert(perfil, { onConflict: 'user_id' });
        if (error) throw error;
      } catch (e) {
        console.warn('[Supabase] completeOnboarding (encolado para reintento):', e);
        await enqueueWrite({ table: 'user_profiles', payload: perfil, onConflict: 'user_id' });
      }

      // La historia de origen: el dolor declarado + hacia dónde va. Es la
      // primera entrada de su línea de tiempo y el ancla del arco — el día 60
      // el usuario puede mirar atrás y leer desde dónde partió. Import
      // dinámico y fire-and-forget: la memoria degrada, el onboarding no.
      if (payload.painPoint?.trim() || payload.northStar.purpose.trim()) {
        try {
          const { seedHeroOrigin } = await import('@/lib/memory');
          await seedHeroOrigin(uid, {
            painPoint: payload.painPoint?.trim() || null,
            purpose:   payload.northStar.purpose.trim() || null,
            identity:  payload.northStar.identity.trim() || null,
          });
        } catch (e) {
          logSilentError('onboarding.seedHeroOrigin', e);
        }
      }
    },
    [persist, state],
  );

  const updateProfile = useCallback(
    async (profile: UserProfile) => {
      await persist({ ...state, profile });
      const uid = uidRef.current;
      if (!uid) return;
      try {
        const { error } = await db.profiles().update({ name: profile.name }).eq('user_id', uid);
        if (error) throw error;
      } catch (e) {
        console.warn('[Supabase] updateProfile (encolado para reintento):', e);
        await enqueueWrite({ table: 'user_profiles', payload: { user_id: uid, name: profile.name }, onConflict: 'user_id' });
      }
    },
    [persist, state],
  );

  const updateNorthStar = useCallback(
    async (northStar: NorthStar) => {
      await persist({ ...state, northStar });
      const uid = uidRef.current;
      if (!uid) return;
      // Sin try/catch: el error de Supabase SUBE al caller. Antes se tragaba
      // con console.warn y norte.tsx mostraba "NORTE DECLARADO ✓" sobre un
      // guardado que nunca llegó a la base — el usuario recargaba y veía su
      // texto viejo sin ninguna pista de por qué. El estado local ya quedó
      // persistido arriba (no se pierde nada); lo que no puede pasar es
      // fingir que la sincronización ocurrió.
      const { error } = await db.profiles().upsert({
        user_id:         uid,
        purpose:         northStar.purpose,
        identity:        northStar.identity,
        non_negotiables: northStar.nonNegotiables,
        daily_reminder:  northStar.dailyReminder,
      }, { onConflict: 'user_id' });
      if (error) throw error;
    },
    [persist, state],
  );

  const saveCheckIn = useCallback(
    async (checkIn: Omit<CheckIn, 'id' | 'date'>): Promise<'synced' | 'queued' | 'local'> => {
      const now     = new Date();
      const dateStr = localDateKey(now);
      const id      = `ci-${dateStr}`;

      const nextCheckIn: CheckIn = { ...checkIn, id, date: now.toISOString() };
      const next: LifeFlowState = {
        ...state,
        checkIns: [nextCheckIn, ...state.checkIns.filter((c) => !isSameDay(c.date, now))],
      };
      await persist(next);

      const uid = uidRef.current;
      if (!uid) return 'local';

      // Compute sovereign score for profile update
      const newScore = Math.round(
        (checkIn.energy + checkIn.clarity + (10 - checkIn.stress) + checkIn.sleep) / 4 * 100,
      );

      const checkInPayload = {
        user_id:         uid,
        date:            dateStr,
        energy:          checkIn.energy,
        clarity:         checkIn.clarity,
        stress:          checkIn.stress,
        sleep:           checkIn.sleep,
        system_need:     checkIn.systemNeed,
        sovereign_score: newScore,
        // Dónde lo sintió. Sin esto, lo que la persona señala en su propio
        // cuerpo moría en el teléfono: no llegaba a Supabase, ni a Norman, ni
        // al dossier del coach, y se perdía al reinstalar. La promesa de
        // "cuarta vez esta semana en la mandíbula" era falsa sin esta línea.
        // La columna la añade 20260804000000; el upsert degrada solo si aún
        // no está aplicada (el catch de abajo lo encola igual).
        zones:           checkIn.zones ?? null,
        // Hasta seis coordenadas normalizadas con región y lado. JSONB permite
        // conservar precisión sin convertir cada toque en una tabla hija.
        body_points:     checkIn.bodyPoints ?? null,
      };
      let syncStatus: 'synced' | 'queued' = 'synced';
      // supabase-js v2 NO lanza en error de servidor: resuelve con `{ error }`.
      // Mandar `zones` contra una base sin la migración 20260804000000 devuelve
      // PGRST204, que rechaza la FILA ENTERA — no solo el campo. Sin leer
      // `error`, el catch no se dispara, no se encola nada, `syncStatus` queda
      // 'synced' y el usuario ve un check verde mientras su racha, su score y
      // los datos que ve Norman se quedan en los de ayer. Un check-in perdido
      // en silencio es el peor fallo posible en el loop central.
      //
      // Mismo patrón de degradación que `persistMentorMessages` (:36-84):
      // detectar la columna ausente, marcarla, y reintentar sin ella.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const checkins = () => db.checkins() as any;
      const upsertCheckIn = async (payload: Record<string, unknown>) => {
        const { error } = await checkins().upsert(payload, { onConflict: 'user_id,date' });
        if (error) throw error;
      };
      const availablePayload = (): Record<string, unknown> => {
        let payload: Record<string, unknown> = checkInPayload;
        if (_zonesColMissing) {
          const { zones: _drop, ...rest } = payload;
          payload = rest;
        }
        if (_bodyPointsColMissing) {
          const { body_points: _drop, ...rest } = payload;
          payload = rest;
        }
        return payload;
      };
      try {
        // Las dos migraciones pueden desplegarse en momentos distintos. Cada
        // PGRST204 elimina solo la columna ausente y reintenta la fila completa.
        for (let attempt = 0; attempt < 3; attempt += 1) {
          try {
            await upsertCheckIn(availablePayload());
            break;
          } catch (e) {
            if (!_zonesColMissing && isMissingZonesColumn(e)) {
              _zonesColMissing = true;
              continue;
            }
            if (!_bodyPointsColMissing && isMissingBodyPointsColumn(e)) {
              _bodyPointsColMissing = true;
              continue;
            }
            throw e;
          }
        }
      } catch (e) {
        const payload = availablePayload();
        console.warn('[Supabase] saveCheckIn (encolado para reintento):', e);
        await enqueueWrite({ table: 'daily_checkins', payload, onConflict: 'user_id,date' });
        syncStatus = 'queued';
      }

      // Also update profile with latest score — sin esperar: es un derivado
      // (score/racha) y no debe alargar la confirmación del check-in.
      // Racha real. Era `next.checkIns.length` (total histórico), y este es el
      // valor que el admin lee como proxy de "activo últimos 7 días"
      // (lib/admin/queries.ts) — con el conteo total nunca volvía a 0.
      const streak = computeStreak(next.checkIns, now);
      void Promise.resolve(db.profiles().upsert({
        user_id:         uid,
        sovereign_score: newScore,
        streak,
        total_days:      calcProtocolDay(state.protocolStartDate),
      }, { onConflict: 'user_id' })).catch((e: unknown) => console.warn('[Supabase] updateProfile score:', e));

      return syncStatus;
    },
    [persist, state],
  );

  const sendMentorMessage = useCallback(
    async (text: string) => {
      const now = new Date().toISOString();
      const userMsg: MentorMessage = { id: `u-${Date.now()}`, role: 'user', text, createdAt: now };
      const replyText = mentorReply(text, state, latestCheckIn);
      const mentorMsg: MentorMessage = { id: `m-${Date.now()}`, role: 'mentor', text: replyText, createdAt: now };

      await persist({
        ...state,
        mentorMessages: [...state.mentorMessages, userMsg, mentorMsg],
      });

      const uid = uidRef.current;
      if (!uid) return;

      try {
        await db.messages().insert([
          { user_id: uid, role: 'user',      content: text,      created_at: now },
          { user_id: uid, role: 'assistant', content: replyText, created_at: now },
        ]);
      } catch (e) {
        console.warn('[Supabase] sendMentorMessage:', e);
      }
    },
    [latestCheckIn, persist, state],
  );

  const addMentorMessages = useCallback(
    async (userMsg: MentorMessage, mentorMsg: MentorMessage) => {
      const next: LifeFlowState = {
        ...state,
        mentorMessages: [...state.mentorMessages, userMsg, mentorMsg].slice(-20),
      };
      await persist(next);

      const uid = uidRef.current;
      if (!uid) return;

      // Outbox idempotente: nunca lanza; encola si falla la red (no se pierde).
      await persistMentorMessages(uid, userMsg, mentorMsg);
    },
    [persist, state],
  );

  const saveLessonTask = useCallback(
    async (lessonId: string, responses: Record<string, string>) => {
      const template = LESSON_TASKS[lessonId];
      if (!template) return;

      const completed: LessonTask = {
        ...template,
        completedAt: new Date().toISOString(),
        responses,
      };
      const next: LifeFlowState = {
        ...state,
        completedTasks: { ...state.completedTasks, [lessonId]: completed },
      };
      await persist(next);

      const uid = uidRef.current;
      if (!uid) return;

      const taskPayload = {
        user_id:      uid,
        lesson_id:    lessonId,
        lesson_title: template.title,
        module_id:    lessonId.split('-')[0],
        responses:    responses,
        completed_at: completed.completedAt,
      };
      try {
        const { error } = await db.tasks().upsert(taskPayload, { onConflict: 'user_id,lesson_id' });
        if (error) throw error;
      } catch (e) {
        console.warn('[Supabase] saveLessonTask (encolado para reintento):', e);
        await enqueueWrite({ table: 'lesson_tasks', payload: taskPayload, onConflict: 'user_id,lesson_id' });
      }
    },
    [persist, state],
  );

  const markLessonComplete = useCallback(
    async (lessonId: string) => {
      if (state.completedLessons.includes(lessonId)) return;
      const next: LifeFlowState = {
        ...state,
        completedLessons: [...state.completedLessons, lessonId],
      };
      await persist(next);

      const uid = uidRef.current;
      if (!uid) return;

      const completedPayload = {
        user_id:      uid,
        lesson_id:    lessonId,
        module_id:    lessonId.split('-')[0],
        completed_at: new Date().toISOString(),
      };
      try {
        // supabase-js no lanza: sin leer `error`, la lección se perdía en silencio.
        const { error } = await db.completed().upsert(completedPayload, { onConflict: 'user_id,lesson_id' });
        if (error) throw error;
      } catch (e) {
        console.warn('[Supabase] markLessonComplete (encolado para reintento):', e);
        await enqueueWrite({ table: 'completed_lessons', payload: completedPayload, onConflict: 'user_id,lesson_id' });
      }
    },
    [persist, state],
  );

  const saveWellnessSession = useCallback(
    async (session: WellnessSession) => {
      const id = session.id;
      // Sobre el estado del momento, no el del render: una práctica termina
      // sola y podía pisar el check-in que se acababa de guardar.
      setState((prev) => {
        const next: LifeFlowState = {
          ...prev,
          wellnessSessions: [session, ...prev.wellnessSessions.filter((s) => s.id !== id)].slice(0, 500),
        };
        void writeLocal(STATE_KEY, next);
        return next;
      });

      // ── Update wellness store totals ──────────────────────────────────────────
      const addedMinutes = Math.round((session.durationSeconds ?? 0) / 60);
      const prevUser = useWellnessStore.getState().user;
      const newTotalMinutes = (prevUser.totalWellnessMinutes ?? 0) + addedMinutes;

      // Update weekly activity (0=Monday … 6=Sunday)
      const weeklyActivity = [...prevUser.weeklyActivity] as typeof prevUser.weeklyActivity;
      const dayIdx = (new Date().getDay() + 6) % 7; // convert Sun=0 → Mon=0
      weeklyActivity[dayIdx] = true;

      useWellnessStore.getState().setUserData({
        totalWellnessMinutes: newTotalMinutes,
        weeklyActivity,
      });

      const uid = uidRef.current;
      if (!uid) return;

      await persistWellnessSession(uid, {
        user_id:          uid,
        type:             session.type,
        session_name:     session.sessionName,
        duration_seconds: session.durationSeconds,
        completed_at:     session.completedAt,
        metadata:         (session.metadata ?? null) as import('@/types/supabase').Json | null,
      }, id);

      // ── Wellness bonus for Score Soberano ─────────────────────────────────────
      const bonusMap: Record<string, number> = {
        meditation: 5,
        breathing:  3,
        binaural:   2,
      };
      const bonus = fueCompleta(session) ? bonusMap[session.type] ?? 0 : 0;
      if (bonus > 0 && uid) {
        try {
          // Fetch current score and add bonus (capped at 1000)
          const { data: profile } = await db.profiles().select('sovereign_score').eq('user_id', uid).single();
          const currentScore = (profile?.sovereign_score ?? 0) as number;
          const newScore = Math.min(1000, currentScore + bonus);
          await db.profiles().update({ sovereign_score: newScore }).eq('user_id', uid).throwOnError();
        } catch (e) {
          console.warn('[Supabase] wellness bonus:', e);
        }
      }
    },
    [],
  );

  const resetOnboarding = useCallback(async () => {
    await persist({ ...state, onboardingCompleted: false });
    const uid = uidRef.current;
    if (!uid) return;
    try {
      await db.profiles().update({ protocol_start_date: null }).eq('user_id', uid);
    } catch (e) {
      console.warn('[Supabase] resetOnboarding:', e);
    }
  }, [persist, state]);

  const clearData = useCallback(async () => {
    const uid = uidRef.current;
    if (uid) {
      try {
        await Promise.all([
          db.messages().delete().eq('user_id', uid),
          db.checkins().delete().eq('user_id', uid),
          db.completed().delete().eq('user_id', uid),
          db.tasks().delete().eq('user_id', uid),
          db.profiles().delete().eq('user_id', uid),
        ]);
      } catch (e) {
        console.warn('[Supabase] clearData:', e);
      }
      await supabase.auth.signOut();
      applyUid(null);
    }
    await removeLocal(STATE_KEY);
    setState(defaultState);
  }, []);

  const loadMoreMentorMessages = useCallback(async (currentCount: number): Promise<boolean> => {
    const uid = uidRef.current;
    if (!uid) return false;
    try {
      const { data: olderRows } = await db.messages()
        .select('*')
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .range(currentCount, currentCount + 49);

      if (!olderRows || olderRows.length === 0) return false;

      const olderMessages: MentorMessage[] = (olderRows as Array<{
        id: string; role: string; content: string; created_at: string | null;
      }>).map((m) => ({
        id:        m.id,
        role:      (m.role === 'assistant' ? 'mentor' : m.role) as 'mentor' | 'user',
        text:      m.content,
        createdAt: m.created_at ?? new Date().toISOString(),
      })).reverse();

      setState((prev) => ({
        ...prev,
        mentorMessages: [...olderMessages, ...prev.mentorMessages],
      }));
      return olderRows.length === 50;
    } catch {
      return false;
    }
  }, []);

  const deleteAccount = useCallback(async (): Promise<void> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('No session');
    const { error } = await supabase.functions.invoke('delete-account');
    if (error) throw new Error(error.message);
    await removeLocal(STATE_KEY);
    setState(defaultState);
    applyUid(null);
  }, []);

  const exportData = useCallback(async (): Promise<string> => {
    const uid = uidRef.current;
    const payload: Record<string, unknown> = {
      exportedAt:        new Date().toISOString(),
      profile:           state.profile,
      northStar:         state.northStar,
      protocolStartDate: state.protocolStartDate,
      checkIns:          state.checkIns,
      mentorMessages:    state.mentorMessages.slice(-200),
      completedLessons:  state.completedLessons,
      completedTasks:    state.completedTasks,
      wellnessSessions:  state.wellnessSessions,
    };
    if (uid) {
      const { data: journal } = await db.journal().select('id,content,created_at').eq('user_id', uid);
      payload.journalEntries = journal ?? [];
    }
    return JSON.stringify(payload, null, 2);
  }, [state]);

  const refreshTier = useCallback(async () => {
    const uid = uidRef.current;
    if (!uid) return;
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (supabase as any)
        .from('profiles')
        .select('subscription_tier, subscription_expires_at')
        .eq('id', uid)
        .single();
      if (data?.subscription_tier) {
        setState((prev) => {
          const next: LifeFlowState = {
            ...prev,
            subscriptionTier:      data.subscription_tier,
            subscriptionExpiresAt: data.subscription_expires_at ?? null,
          };
          writeLocal(STATE_KEY, next);
          return next;
        });
      }
    } catch { /* ignore */ }
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    applyUid(null);
    await removeLocal(STATE_KEY);
    // Las claves narrativas también. Se quedaban, así que la SEGUNDA cuenta que
    // entrara en este dispositivo heredaba el "ya te vi antes" de la primera:
    // recibía "Bienvenido de nuevo" su día 0, y su primer check-in comparaba
    // contra la racha de otra persona.
    await removeLocal('hero:v1');
    await removeLocal('milestone:v1');
    await removeLocal('jornada:v1');
    await removeLocal('ritual:v1');
    await removeLocal('guia-voz:v1');
    setState(defaultState);
  }, []);

  // isSubscribed reconciliado: recibo RevenueCat + tier de la DB + expiración.
  // Resuelve el split-brain RC↔DB y exige expiresAt > now (tier vencido ≠ premium).
  const isSubscribed = useMemo(
    () => resolveEntitlement({
      dbTier: state.subscriptionTier,
      expiresAt: state.subscriptionExpiresAt,
      rcActive,
    }).isPremium,
    [state.subscriptionTier, state.subscriptionExpiresAt, rcActive],
  );

  // ── Provider ─────────────────────────────────────────────────────────────────
  return (
    <LifeFlowContext.Provider
      value={{
        state,
        isLoaded,
        isAuthenticated,
        isSubscribed,
        protocolDay,
        userId,
        isLifeFlowOnly,
        latestCheckIn,
        todayCheckIn,
        averages,
        completeOnboarding,
        updateProfile,
        updateNorthStar,
        saveCheckIn,
        sendMentorMessage,
        addMentorMessages,
        saveLessonTask,
        markLessonComplete,
        saveWellnessSession,
        loadMoreMentorMessages,
        deleteAccount,
        exportData,
        resetOnboarding,
        clearData,
        signOut,
        refreshTier,
      }}>
      {children}
    </LifeFlowContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────
export function useLifeFlow() {
  const context = useContext(LifeFlowContext);
  if (!context) throw new Error('useLifeFlow must be used inside LifeFlowProvider');
  return context;
}
