/**
 * Todo el detalle de un cliente (solo panel completo), en cinco secciones plegadas.
 * `?tab=prep|sessions|client|account` abre una de entrada. Nivel, permiso y
 * contraseña viven en /admin/cliente/[id]; aquí solo se enlazan.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  BodyCard, CommunityCard, FastingCard, FriccionesCard, HabitsCard, JournalCard, NutritionCard, SupplementsCard, WellnessSessionsCard,
} from '@/components/admin-activity';
import { WellbeingAlarmCard, WellbeingDot } from '@/components/admin-decision';
import { Boton, Campo, Cargando, Discreto, Lista, Marcar, Nota, Partes, Paso, Pliegue } from '@/components/admin/paso';
import { TrackingCalendar } from '@/components/admin/TrackingCalendar';
import { UsoDeLaApp } from '@/components/admin/UsoDeLaApp';
import { BiometricInsightCard, BiometricSparkline, ConnectionStatusCard, SeedSyntheticControls } from '@/components/biometric';
import { ChurnDriversCard, CoachNextActionCard, RelationalDepthCard, WeeklyMomentumCard } from '@/components/coach-intelligence';
import { AdminNotesCard, ConversationTimeline, ProfileSynopsisCard, RepeatedThemesCard } from '@/components/memory';
import {
  ClientTaskList, ExecutionScoreCard, FailurePatternCard, InterventionQueueCard, MentorReviewDrawer, NextMentorshipAgendaCard,
} from '@/components/mentor-execution';
import { DigestBody, ForSessionCard, LastSessionCard, PrepCommitmentsCard, PrepSignalsCard } from '@/components/mentor-prep';
import { PlaudImport } from '@/components/PlaudImport';
import { getTierLabel } from '@/constants/subscriptions';
import { Fonts, palette } from '@/constants/theme';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { parseAIList, PLAN_PROMPT_TAIL } from '@/hooks/use-mentorship';
import {
  adminDeleteMentorshipSession, adminToggleMentorshipTask, adminUpdateActionPlan, deactivateMembership,
  recalculateUserMLAction, sendMessageAsNorman, updateUserProfile,
} from '@/lib/admin/actions';
import {
  fetchMentorConversations, fetchUserActivityBundle, fetchUserAuditLog, fetchUserCheckIns, fetchUserDetail,
  fetchUserEvents, fetchUserMemory, fetchUserMentorship,
  type AdminMentorshipData, type AdminMentorshipSession, type UserActivityBundle, type UserMemoryBundle,
} from '@/lib/admin/queries';
import type { AdminUserDetail, AuditLogEntry, LiveEvent, MentorConversation, UserMembership } from '@/lib/admin/types';
import { fetchBiometricSnapshot, type BiometricSnapshot } from '@/lib/biometric';
import type { Scenario } from '@/lib/biometricSimulator';
import { fetchCoachIntelligence } from '@/lib/coachIntelligence';
import type { CoachIntelligence } from '@/lib/coachIntelligenceLogic';
import { showAlert } from '@/lib/confirm';
import { dismissConfrontation, fetchConfrontationItems } from '@/lib/confrontation';
import type { ConfrontationItem } from '@/lib/confrontationLogic';
import { addAdminNote, fetchSessionDigests, type SessionDigestRow } from '@/lib/memory';
import { deskWeek } from '@/lib/mentorDeskLogic';
import { fetchUserExecution, submitReview, type ExecutionBundle, type MentorTask } from '@/lib/mentorExecution';
import { buildInterventions } from '@/lib/mentorExecutionLogic';
import { formatDay, prepCommitments, prepSignals, type PrepCommitment } from '@/lib/mentorPrepLogic';
import { leerCambio } from '@/lib/puertasLogic';
import { generateWeeklySessionIfNeeded } from '@/lib/weekly-session-generator';
import { wellbeingAlarm, wellbeingScore } from '@/lib/wellbeingLogic';

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Agrega los temas más recurrentes de los resúmenes (más frecuentes primero). */
function aggregateThemes(summaries: { key_topics?: string[] }[]): string[] {
  const counts = new Map<string, number>();
  for (const s of summaries) {
    for (const t of s.key_topics ?? []) {
      const k = t.trim();
      if (!k) continue;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t).slice(0, 10);
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `hace ${mins}m`;
  if (mins < 1440) return `hace ${Math.floor(mins / 60)}h`;
  return `hace ${Math.floor(mins / 1440)}d`;
}

function formatDate(iso: string | null | undefined) {
  return formatDay(iso);
}

// El dueño lo pidió literal: "un cuadro enorme en cada persona EXACTAMENTE
// que le pregunto a la IA". `timeAgo` ("hace 3h") sirve para ojear, no para
// auditar — la fecha y hora exactas son las que hacen el cuadro accionable.
function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('es-CO', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

// action_plan es jsonb heterogéneo (strings u objetos {title|task|text}) — normalizar
// a la forma que escribe el hook del usuario antes de cualquier edición admin.
type NormalizedPlanItem = { text: string; week?: number | null; source?: string; done?: boolean };

function planItemLabel(it: unknown): string {
  if (typeof it === 'string') return it;
  const o = it as { title?: string; task?: string; text?: string } | null;
  return o?.title ?? o?.task ?? o?.text ?? JSON.stringify(it);
}

function normalizePlan(arr: unknown[], week: number | null): NormalizedPlanItem[] {
  return arr.map((it) => {
    const o = (typeof it === 'object' && it ? it : {}) as { week?: number | null; source?: string; done?: boolean };
    return {
      text: planItemLabel(it),
      week: o.week ?? week,
      source: o.source ?? 'manual',
      done: Boolean(o.done),
    };
  });
}

const RIESGO: Record<string, string> = { low: 'Bajo', medium: 'Medio', high: 'Alto', critical: 'Crítico' };
const pct = (v?: number | null) => `${Math.round((v ?? 0) * 100)} %`;

/** Una sesión: lo repartido primero, las notas crudas plegadas y su plan, que se marca y se corrige aquí. */
function Sesion({ sesion, digest, busy, guardar, generar, borrar }: {
  sesion: AdminMentorshipSession; digest?: SessionDigestRow; busy: boolean;
  guardar: (plan: NormalizedPlanItem[]) => Promise<boolean>; generar: () => void; borrar: () => void;
}) {
  const [nueva, setNueva] = useState('');
  const plan = normalizePlan(sesion.action_plan, sesion.week);
  const repartida = !!digest && (!!digest.summary || digest.talked.length > 0);
  const notas = sesion.notes?.trim();
  return (
    <>
      {repartida && <DigestBody digest={digest!} compact />}
      {repartida && !!notas
        ? <Pliegue titulo="Notas completas"><Partes partes={[['Notas', notas]]} /></Pliegue>
        : <Partes partes={[['Notas', notas || 'Sin notas']]} />}
      {plan.length > 0 && (
        <Marcar items={plan.map((x, i) => ({
          key: `${i}`, titulo: x.text, hecho: !!x.done, busy, onPress: () => { void guardar(plan.map((p, j) => (j === i ? { ...p, done: !p.done } : p))); },
        }))} />
      )}
      <Campo label="Nueva acción" value={nueva} onChangeText={setNueva} />
      <Discreto
        label="Agregarla a su plan"
        disabled={busy || !nueva.trim()}
        onPress={() => { void guardar([...plan, { text: nueva.trim(), week: sesion.week, source: 'manual', done: false }]).then((ok) => { if (ok) setNueva(''); }); }}
      />
      {!!notas && <Discreto label={busy ? 'Un momento…' : 'Que Norman arme el plan'} disabled={busy} onPress={generar} />}
      {plan.length > 0 && (
        <Pliegue titulo="Quitar una acción">
          <Lista items={plan.map((x, i) => ({ key: `${i}`, titulo: x.text, detalle: 'Toca para quitarla', onPress: () => { if (!busy) void guardar(plan.filter((_, j) => j !== i)); } }))} />
        </Pliegue>
      )}
      <Discreto peligro label="Borrar esta sesión" disabled={busy} onPress={borrar} />
    </>
  );
}

export default function UserDetailScreen() {
  const { id: userId, tab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const router = useRouter();
  const { userId: adminId } = useLifeFlow();

  const [user, setUser] = useState<AdminUserDetail | null>(null);
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [conversations, setConversations] = useState<MentorConversation[]>([]);
  const [checkIns, setCheckIns] = useState<{ date: string; energy: number; clarity: number; stress: number; sleep: number }[]>([]);
  const [mentorship, setMentorship] = useState<AdminMentorshipData>({ sessions: [], tasks: [] });
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [falla, setFalla] = useState(false);
  const [recalcLoading, setRecalcLoading] = useState(false);
  // Lo que la persona pregunta, sin las respuestas mezcladas.
  const questions = useMemo(() => conversations.filter((c) => c.role === 'user'), [conversations]);
  const [weeklySession, setWeeklySession] = useState<{ ai_message: string; week_number: number } | null>(null);
  const [generatingSession, setGeneratingSession] = useState(false);
  const [memory, setMemory] = useState<UserMemoryBundle>({ profile: null, summaries: [], briefing: null, notes: [] });
  const [genBrief, setGenBrief] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [noteBusy, setNoteBusy] = useState(false);
  const [execution, setExecution] = useState<ExecutionBundle>({ tasks: [], scores: null, reviews: [], prep: null });
  const [reviewTask, setReviewTask] = useState<MentorTask | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [mentTaskBusy, setMentTaskBusy] = useState<string | null>(null);
  const [planBusy, setPlanBusy] = useState<string | null>(null);
  const [mentError, setMentError] = useState<string | null>(null);
  const [bio, setBio] = useState<BiometricSnapshot>({ series: [], latestInsight: null, connections: [] });
  const [seeding, setSeeding] = useState(false);
  const [activity, setActivity] = useState<UserActivityBundle>({
    habits: [], habitLogs: [], fasting: [], body: [], nutrition: null, supplements: [],
    journal: [], wellness: [], posts: [], reactionsGiven: 0, dmsSent: 0, dmLastActivity: null,
  });
  const [frictions, setFrictions] = useState<ConfrontationItem[]>([]);
  const [coachCI, setCoachCI] = useState<CoachIntelligence | null>(null);
  const [digests, setDigests] = useState<Map<string, SessionDigestRow>>(new Map());
  const [commitBusy, setCommitBusy] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState('');
  const [nombre, setNombre] = useState<string | null>(null);
  const [etiqueta, setEtiqueta] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    setFalla(false);
    fetchSessionDigests(userId).then((rows) => setDigests(new Map(rows.map((d) => [d.session_id, d]))));
    const [userDetail, evts, convs, cis, ment, audit, memo, exec, bioSnap, act, frix] = await Promise.all([
      fetchUserDetail(userId),
      fetchUserEvents(userId, 30),
      fetchMentorConversations(userId, 100),
      fetchUserCheckIns(userId),
      fetchUserMentorship(userId),
      fetchUserAuditLog(userId),
      fetchUserMemory(userId),
      fetchUserExecution(userId),
      fetchBiometricSnapshot(userId),
      fetchUserActivityBundle(userId),
      fetchConfrontationItems(userId).catch(() => [] as ConfrontationItem[]),
    ]);
    setUser(userDetail);
    setEvents(evts);
    setConversations(convs);
    setCheckIns(cis as typeof checkIns);
    setMentorship(ment);
    setAuditLog(audit);
    setMemory(memo);
    setExecution(exec);
    setBio(bioSnap);
    setActivity(act);
    setFrictions(frix);
    setFalla(!userDetail);
    setLoading(false);

    // Coach Intelligence v2: corre DESPUÉS del paint para no bloquear la primera
    // pintura del dossier. Reusa las queries del bundle (degradable a vacío).
    fetchCoachIntelligence(userId)
      .then(({ ci }) => setCoachCI(ci))
      .catch(() => setCoachCI(null));
  }, [userId]);

  const handleDismissFriction = useCallback(async (itemId: string, reason: string) => {
    if (!userId) return;
    await dismissConfrontation({ userId, itemId, reason, adminId: adminId ?? undefined });
    const next = await fetchConfrontationItems(userId).catch(() => [] as ConfrontationItem[]);
    setFrictions(next);
  }, [userId, adminId]);

  const handleSeed = useCallback(async (scenario: Scenario) => {
    if (!userId) return;
    setSeeding(true);
    try {
      const { seedSyntheticData } = await import('@/lib/biometric');
      await seedSyntheticData(userId, scenario, 14);
      setBio(await fetchBiometricSnapshot(userId));
    } finally {
      setSeeding(false);
    }
  }, [userId]);

  const handleClearSynthetic = useCallback(async () => {
    if (!userId) return;
    setSeeding(true);
    try {
      const { clearSyntheticData } = await import('@/lib/biometric');
      await clearSyntheticData(userId);
      setBio(await fetchBiometricSnapshot(userId));
    } finally {
      setSeeding(false);
    }
  }, [userId]);

  const handleSubmitReview = useCallback(
    async (review: { review_status: string; quality: string; evidence_confidence: string; failure_type: string; mentor_action: string; notes: string }) => {
      if (!reviewTask?.id || !userId) return;
      setReviewBusy(true);
      try {
        await submitReview({ task_id: reviewTask.id, user_id: userId, reviewer_id: adminId ?? undefined, ...review });
        setExecution(await fetchUserExecution(userId));
        setReviewTask(null);
      } finally {
        setReviewBusy(false);
      }
    },
    [reviewTask, userId, adminId],
  );

  useEffect(() => { load(); }, [load]);

  const handleGenerateBriefing = useCallback(async () => {
    if (!userId) return;
    setGenBrief(true);
    setBriefError(null);
    try {
      const { generateAdminBriefing } = await import('@/lib/memorySummarizer');
      const result = await generateAdminBriefing(userId, { userName: user?.name });
      if (!result) { setBriefError('No se pudo generar el briefing — reintenta.'); return; }
      setMemory(await fetchUserMemory(userId));
    } finally {
      setGenBrief(false);
    }
  }, [userId, user?.name]);

  const handleAddNote = useCallback(async (note: string) => {
    if (!userId || !adminId) return;
    setNoteBusy(true);
    try {
      await addAdminNote(userId, adminId, note);
      setMemory(await fetchUserMemory(userId));
    } finally {
      setNoteBusy(false);
    }
  }, [userId, adminId]);

  // ── Mentoría operable desde admin ──────────────────────────────────────────
  const reloadMentorship = useCallback(async () => {
    if (!userId) return;
    setMentorship(await fetchUserMentorship(userId));
  }, [userId]);

  const handleToggleMentTask = useCallback(async (taskId: string, completed: boolean) => {
    if (!userId || !adminId || mentTaskBusy) return;
    setMentTaskBusy(taskId);
    setMentError(null);
    try {
      const res = await adminToggleMentorshipTask({ adminId, userId, taskId, completed });
      if (!res.success) setMentError(res.error ?? 'No se pudo actualizar la tarea');
      await reloadMentorship();
    } finally {
      setMentTaskBusy(null);
    }
  }, [userId, adminId, mentTaskBusy, reloadMentorship]);

  const savePlan = useCallback(async (sessionId: string, actionPlan: NormalizedPlanItem[]): Promise<boolean> => {
    if (!userId || !adminId) return false;
    setPlanBusy(sessionId);
    setMentError(null);
    try {
      const res = await adminUpdateActionPlan({ adminId, userId, sessionId, actionPlan });
      if (!res.success) setMentError(res.error ?? 'No se pudo guardar el plan');
      await reloadMentorship();
      return res.success;
    } finally {
      setPlanBusy(null);
    }
  }, [userId, adminId, reloadMentorship]);

  const handleToggleCommitment = useCallback(async (c: PrepCommitment) => {
    const sess = mentorship.sessions.find((x) => x.id === c.sessionId);
    if (!sess) return;
    const plan = normalizePlan(sess.action_plan, sess.week)
      .map((p, i) => (i === c.index ? { ...p, done: c.state !== 'cumplido' } : p));
    setCommitBusy(`${c.sessionId}:${c.index}`);
    try { await savePlan(sess.id, plan); } finally { setCommitBusy(null); }
  }, [mentorship.sessions, savePlan]);

  const handleGenerateSessionPlan = useCallback(async (sess: { id: string; week: number | null; notes: string | null }) => {
    if (!userId || !adminId || planBusy) return;
    if (!sess.notes?.trim()) { setMentError('La sesión no tiene notas de las que derivar un plan.'); return; }
    setPlanBusy(sess.id);
    setMentError(null);
    try {
      const { streamMentorResponse } = await import('@/lib/mentor');
      const { makeMinimalContext } = await import('@/lib/memorySummarizer');
      const ctx = makeMinimalContext(user?.name ?? undefined);
      const prompt =
        'A partir de estas NOTAS de la sesión de mentoría del cliente, construye su PLAN DE ACCIÓN para la próxima semana. ' +
        PLAN_PROMPT_TAIL +
        '\n\nNOTAS:\n' + sess.notes;
      let out = '';
      await streamMentorResponse(ctx, prompt, [], (delta: string) => { out += delta; });
      const items = parseAIList(out).map((text) => ({ text, week: sess.week, source: 'ia', done: false }));
      if (!items.length) { setMentError('Norman no devolvió acciones — reintenta.'); return; }
      const res = await adminUpdateActionPlan({ adminId, userId, sessionId: sess.id, actionPlan: items });
      if (!res.success) setMentError(res.error ?? 'No se pudo guardar el plan');
      await reloadMentorship();
    } finally {
      setPlanBusy(null);
    }
  }, [userId, adminId, planBusy, user?.name, reloadMentorship]);

  const handleDeleteMentSession = useCallback(async (sessionId: string) => {
    if (!userId || !adminId) return;
    setMentError(null);
    const res = await adminDeleteMentorshipSession({ adminId, userId, sessionId });
    if (!res.success) setMentError(res.error ?? 'No se pudo borrar la sesión');
    await reloadMentorship();
  }, [userId, adminId, reloadMentorship]);

  const borrarSesion = (sesionId: string) => showAlert('Borrar sesión', 'Se borran sus notas y su plan. No se puede deshacer.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Borrar', style: 'destructive', onPress: () => { void handleDeleteMentSession(sesionId); } },
  ]);

  const guardarIdentidad = async () => {
    if (!userId || !adminId || !user) return;
    setOcupado(true);
    const res = await updateUserProfile({ adminId, userId, name: nombre ?? user.name, label: etiqueta ?? user.role });
    if (res.success) { await load(); setNombre(null); setEtiqueta(null); } else showAlert('No se pudo guardar', res.error ?? 'Inténtalo de nuevo.');
    setOcupado(false);
  };

  const desactivar = (m: UserMembership) => showAlert('Desactivar membresía', `¿Desactivar ${getTierLabel(m.product)}?`, [
    { text: 'Cancelar', style: 'cancel' },
    {
      text: 'Desactivar',
      style: 'destructive',
      onPress: async () => {
        if (!adminId || !userId) return;
        const res = await deactivateMembership({ adminId, membershipId: m.id, userId });
        if (!res.success) showAlert('No se desactivó', res.error ?? 'Inténtalo de nuevo.');
        await load();
      },
    },
  ]);

  // Recalcula los dos motores: el del servidor y Coach Intelligence, con datos frescos.
  const recalcular = async () => {
    if (!adminId || !userId) return;
    setRecalcLoading(true);
    const res = await recalculateUserMLAction({ adminId, userId });
    if (!res.success) showAlert('No se recalculó', res.error ?? 'Inténtalo de nuevo.');
    await load();
    setRecalcLoading(false);
  };

  const enviarMensaje = async () => {
    if (!adminId || !userId || !mensaje.trim()) return;
    setOcupado(true);
    const res = await sendMessageAsNorman({ adminId, userId, message: mensaje.trim() });
    setOcupado(false);
    if (res.success) setMensaje('');
    showAlert(res.success ? 'Enviado' : 'No se envió', res.success ? 'Ya está en su chat con Norman.' : res.error ?? 'Lo que escribiste sigue aquí. Inténtalo de nuevo.');
  };

  const handleGenerateWeeklySession = async () => {
    if (!userId || !user) return;
    setGeneratingSession(true);
    try {
      const userAny = user as any;
      const session = await generateWeeklySessionIfNeeded(userId, userAny.protocol_day ?? 1, {
        full_name:       user.name,
        role:            user.role ?? 'Empresario',
        current_module:  'Módulo 1 - Guerrero Mentalidad',
        sovereign_score: userAny.sovereign_score ?? 0,
      });
      if (session) setWeeklySession(session);
      else showAlert('Sin cambios', 'Ya existe una sesión para esta semana.');
    } catch { showAlert('Error', 'No se pudo generar la sesión.'); }
    setGeneratingSession(false);
  };

  // Burnout risk from last 7 check-ins
  const burnoutRisk = (() => {
    if (!checkIns.length) return null;
    const last7 = checkIns.slice(0, 7);
    const avgStress = last7.reduce((s, c) => s + c.stress, 0) / last7.length;
    const avgEnergy = last7.reduce((s, c) => s + c.energy, 0) / last7.length;
    if (avgStress > 7 && avgEnergy < 4) return 'Alto';
    if (avgStress > 6 && avgEnergy < 5) return 'Medio';
    return 'Bajo';
  })();

  if (loading) return <Cargando />;
  if (falla || !user) {
    return (
      <Paso titulo="No pudimos abrir este cliente." detalle="Puede ser la conexión, o que su cuenta ya no exista.">
        <Boton label="INTENTAR DE NUEVO" onPress={() => { setLoading(true); void load(); }} />
      </Paso>
    );
  }

  // ── Preparar sesión: todo derivado de datos reales ──
  // `created_at` aquí es protocol_start_date: vacío si el cliente nunca abrió la
  // app. Entonces la semana se cuenta desde su primera sesión de mentoría.
  const firstSession = mentorship.sessions.map((x) => x.session_date ?? x.created_at).filter(Boolean).sort()[0];
  const week = deskWeek(user.created_at || firstSession, mentorship.sessions);
  const commitments = prepCommitments(mentorship.sessions);
  const signals = prepSignals({
    activityDates: [user.last_sign_in_at, events[0]?.created_at, conversations[0]?.created_at, checkIns[0]?.date],
    checkInDates: checkIns.map((c) => c.date),
    commitments,
  });
  const lastSession = [...mentorship.sessions]
    .filter((x) => x.notes?.trim())
    .sort((a, b) => (b.week ?? 0) - (a.week ?? 0))[0];
  const lastDigest = lastSession ? digests.get(lastSession.id) ?? null : null;
  const activeTier = (user.memberships ?? []).find((m) => m.status === 'active')?.product ?? 'free';
  const openDesk = () => router.push(`/admin/mentor/${userId}` as never);

  const irACliente = (v: string) => router.push(`/admin/cliente/${userId}?v=${v}` as never);
  const memberships = user.memberships ?? [];
  const cursos = user.course_access ?? [];

  return (
    <Paso
      titulo={`${user.name}.`}
      detalle={[
        user.created_at || firstSession ? `Semana ${week}` : 'Sin primera sesión',
        getTierLabel(activeTier),
        user.last_sign_in_at ? `Entró ${timeAgo(user.last_sign_in_at)}` : 'Nunca ha entrado a la app',
      ].join('. ') + '.'}>
      <Boton label="TOMAR NOTAS" onPress={openDesk} />

      <Pliegue titulo="Para la próxima sesión" abierto={tab === 'prep'}>
        <View style={s.cuerpo}>
          <PrepSignalsCard signals={signals} />
          <LastSessionCard
            title="Última sesión"
            dateLabel={lastSession
              ? `Semana ${lastSession.week ?? '—'} · ${formatDate(lastSession.session_date ?? lastSession.created_at)}`
              : 'Sin sesiones todavía'}
            digest={lastDigest}
            onOpenDesk={openDesk}
          />
          <PrepCommitmentsCard items={commitments} busyKey={commitBusy} onToggle={handleToggleCommitment} />
          <ForSessionCard briefing={memory.briefing} generating={genBrief} error={briefError} onGenerate={handleGenerateBriefing} />
        </View>
        <Pliegue titulo={`Lo que dijo y lo que hizo (${frictions.length})`}>
          <FriccionesCard items={frictions} onDismiss={handleDismissFriction} />
        </Pliegue>
        <Pliegue titulo="Escribirle como Norman">
          <Campo label="Mensaje" ayuda="Lo verá en su chat con Norman." multiline value={mensaje} onChangeText={setMensaje} />
          <Discreto label={ocupado ? 'Enviando…' : 'Enviar el mensaje'} disabled={ocupado || !mensaje.trim()} onPress={() => { void enviarMensaje(); }} />
        </Pliegue>
      </Pliegue>

      <Pliegue titulo={`Sus sesiones (${mentorship.sessions.length})`} abierto={tab === 'sessions'}>
        {!!mentError && <Nota error>{mentError}</Nota>}
        {mentorship.sessions.length === 0 && <Nota>Sin sesiones registradas.</Nota>}
        {mentorship.sessions.slice(0, 8).map((x) => (
          <Pliegue key={x.id} titulo={`${x.week != null ? `Semana ${x.week}` : 'Sesión'}, ${formatDate(x.session_date || x.created_at)}`}>
            <Sesion
              sesion={x}
              digest={digests.get(x.id)}
              busy={planBusy === x.id}
              guardar={(plan) => savePlan(x.id, plan)}
              generar={() => { void handleGenerateSessionPlan(x); }}
              borrar={() => borrarSesion(x.id)}
            />
          </Pliegue>
        ))}
        {mentorship.tasks.length > 0 && (
          <Pliegue titulo={`Tareas de la semana (${mentorship.tasks.length})`}>
            <Marcar items={mentorship.tasks.slice(0, 12).map((t) => ({
              key: t.id, titulo: t.title, detalle: t.week != null ? `Semana ${t.week}` : null, hecho: t.completed, busy: mentTaskBusy === t.id,
              onPress: () => { void handleToggleMentTask(t.id, !t.completed); },
            }))} />
          </Pliegue>
        )}
        <Pliegue titulo="Tareas, avance y revisión">
          <View style={s.cuerpo}>
            <ExecutionScoreCard scores={execution.scores} />
            <InterventionQueueCard items={execution.scores ? buildInterventions(execution.scores, execution.tasks) : []} />
            <NextMentorshipAgendaCard prep={execution.prep} />
            <ClientTaskList
              tasks={execution.tasks}
              onReview={setReviewTask}
              title="Tareas del cliente"
              emptyLabel="Sin tareas todavía. Salen de las mentorías y de Norman."
            />
            <FailurePatternCard reviews={execution.reviews} />
          </View>
        </Pliegue>
        <Pliegue titulo="Historia y grabaciones">
          <View style={s.cuerpo}>
            <PlaudImport userId={userId ?? null} userName={user.name} variant="admin" onProcessed={handleGenerateBriefing} />
            <RepeatedThemesCard themes={aggregateThemes(memory.summaries)} />
            <ConversationTimeline summaries={memory.summaries} variant="admin" />
          </View>
        </Pliegue>
        <Pliegue titulo={`Notas del equipo (${memory.notes.length})`}>
          <AdminNotesCard notes={memory.notes} busy={noteBusy} onAdd={handleAddNote} />
        </Pliegue>
        <Pliegue titulo="Sesión semanal de Norman">
          <Discreto label={generatingSession ? 'Generando…' : 'Generar la de esta semana'} disabled={generatingSession} onPress={() => { void handleGenerateWeeklySession(); }} />
          {weeklySession && <Partes partes={[[`Semana ${weeklySession.week_number}`, weeklySession.ai_message]]} />}
        </Pliegue>
      </Pliegue>

      <Pliegue titulo="Cómo está">
        <View style={s.cuerpo}>
          <ProfileSynopsisCard profile={memory.profile} variant="admin" />
          {checkIns.length > 0 && <WellbeingAlarmCard alarm={wellbeingAlarm(checkIns)} />}
        </View>
        {burnoutRisk && <Partes partes={[['Riesgo de agotamiento, últimos 7 registros', burnoutRisk]]} />}
        <Pliegue titulo={`Lo que registra cada día (${checkIns.length})`}>
          {checkIns.length === 0 ? <Nota>Nunca ha hecho check-in.</Nota> : checkIns.slice(0, 14).map((c) => (
            <View key={c.date} style={s.dia}>
              <WellbeingDot score={wellbeingScore(c)} />
              <Text style={s.texto}>
                <Text style={s.claro}>{formatDay(c.date, false)}</Text>
                {`  Energía ${c.energy}, claridad ${c.clarity}, estrés ${c.stress}, sueño ${c.sleep}`}
              </Text>
            </View>
          ))}
        </Pliegue>
        <Pliegue titulo="Señales del modelo">
          {coachCI && (
            <View style={s.cuerpo}>
              <CoachNextActionCard action={coachCI.next_action} />
              <ChurnDriversCard ci={coachCI} />
              <WeeklyMomentumCard momentum={coachCI.momentum} />
              <RelationalDepthCard depth={coachCI.relational} />
            </View>
          )}
          {user.anomaly_detected && <Nota error>{`Algo cambió: ${user.anomaly_type ?? 'sin detalle'}`}</Nota>}
          <Partes partes={[
            ['Participación', user.engagement_score == null ? 'Sin dato' : `${user.engagement_score} de 100`],
            ['Riesgo de irse', user.churn_risk_label ? `${RIESGO[user.churn_risk_label] ?? user.churn_risk_label}, ${pct(user.churn_risk)}` : 'Sin dato'],
            ...(user.cohort_label ? [['Grupo', user.cohort_label] as const] : []),
            ...(user.next_action ? [['Próxima mejor acción', user.next_action] as const] : []),
            ['Lo que más le gusta', [
              ['Binaurales', user.affinity_binaural], ['Respiración', user.affinity_breathing], ['Meditación', user.affinity_meditation],
              ['Lecciones', user.affinity_lessons], ['Mentor', user.affinity_mentor], ['Diario', user.affinity_journaling],
            ].map(([k, v]) => `${k}: ${pct(v as number | undefined)}`).join('\n')],
          ]} />
          <Discreto label={recalcLoading ? 'Calculando…' : 'Calcular de nuevo'} disabled={recalcLoading} onPress={() => { void recalcular(); }} />
        </Pliegue>
        <Pliegue titulo="Su cuerpo, medido">
          <View style={s.cuerpo}>
            <BiometricInsightCard insight={bio.latestInsight} variant="admin" />
            <BiometricSparkline series={bio.series} />
            <ConnectionStatusCard connections={bio.connections} />
          </View>
          {user.biometric_provider ? (
            <Partes partes={[
              ['Dispositivo', user.biometric_provider === 'oura' ? 'Oura Ring' : 'WHOOP'],
              ['Preparación, promedio de 3 días', user.biometric_readiness == null ? 'Sin dato' : `${user.biometric_readiness} de 100`],
              ['Variabilidad del pulso hoy', user.biometric_hrv_ms == null ? 'Sin dato' : `${Math.round(user.biometric_hrv_ms)} ms`],
              ['Pulso en reposo', user.biometric_resting_hr == null ? 'Sin dato' : `${user.biometric_resting_hr} por minuto`],
            ]} />
          ) : <Nota>Sin reloj ni anillo conectado.</Nota>}
          {!!user.biometric_anomaly && (
            <Nota error>{user.biometric_anomaly === 'biometric_stress' ? 'Variabilidad baja: su cuerpo está en tensión.' : 'Pulso en reposo por encima de lo suyo.'}</Nota>
          )}
          <SeedSyntheticControls onSeed={handleSeed} onClear={handleClearSynthetic} busy={seeding} />
        </Pliegue>
        <Pliegue titulo="Hábitos, comida y descanso">
          <View style={s.cuerpo}>
            <HabitsCard habits={activity.habits} logs={activity.habitLogs} />
            <WellnessSessionsCard sessions={activity.wellness} />
            <FastingCard sessions={activity.fasting} />
            <BodyCard measurements={activity.body} />
            <NutritionCard profile={activity.nutrition} />
            <SupplementsCard stacks={activity.supplements} />
          </View>
        </Pliegue>
      </Pliegue>

      <Pliegue titulo="Qué hace en la app" abierto={tab === 'client'}>
        <UsoDeLaApp userId={userId} />
        <Pliegue titulo="Su mes"><TrackingCalendar userId={userId} /></Pliegue>
        <Pliegue titulo={`Lo último que hizo (${events.length})`}>
          {events.length === 0 ? <Nota>Sin actividad registrada.</Nota> : (
            <Partes partes={events.slice(0, 15).map((e) => [e.event_type.replace(/_/g, ' '), [e.screen, timeAgo(e.created_at)].filter(Boolean).join(', ')] as const)} />
          )}
        </Pliegue>
        <Pliegue titulo={`Qué le pregunta a Norman (${questions.length})`}>
          {questions.length === 0 ? <Nota>Sin preguntas registradas.</Nota> : <Partes voz partes={questions.map((q) => [formatDateTime(q.created_at), q.content] as const)} />}
        </Pliegue>
        <Pliegue titulo={`Su conversación con Norman (${conversations.length})`}>
          {conversations.length === 0 ? <Nota>Sin conversaciones.</Nota> : (
            <Partes partes={conversations.slice(0, 10).map((c) => [`${c.role === 'assistant' ? 'Norman' : user.name}, ${timeAgo(c.created_at)}`, c.content] as const)} />
          )}
        </Pliegue>
        <Pliegue titulo="Diario y comunidad">
          <View style={s.cuerpo}>
            <JournalCard entries={activity.journal} />
            <CommunityCard posts={activity.posts} reactionsGiven={activity.reactionsGiven} dmsSent={activity.dmsSent} dmLastActivity={activity.dmLastActivity} />
          </View>
        </Pliegue>
      </Pliegue>

      <Pliegue titulo="Su cuenta" abierto={tab === 'account'}>
        <Partes partes={[['Empezó', user.created_at ? formatDate(user.created_at) : 'Todavía no ha empezado en la app']]} />
        <Lista items={[
          { titulo: 'Su nivel', detalle: 'Lo que compró y hasta cuándo', onPress: () => irACliente('nivel') },
          { titulo: 'Su permiso', detalle: 'Qué puede abrir del panel del equipo', onPress: () => irACliente('permiso') },
          { titulo: 'Contraseña y acceso', detalle: 'Enlace, contraseña nueva o eliminar la cuenta', onPress: () => irACliente('cuenta') },
        ]} />
        <Pliegue titulo="Cambiar su nombre o etiqueta">
          <Campo label="Nombre" value={nombre ?? user.name} onChangeText={setNombre} />
          <Campo label="Etiqueta" ayuda="Por ejemplo: Fundadora, Aprendiz." value={etiqueta ?? user.role ?? ''} onChangeText={setEtiqueta} />
          <Discreto label={ocupado ? 'Guardando…' : 'Guardar'} disabled={ocupado || !(nombre ?? user.name).trim()} onPress={() => { void guardarIdentidad(); }} />
        </Pliegue>
        <Pliegue titulo={`Membresías activas (${memberships.length})`}>
          {memberships.length === 0 && <Nota>Sin membresías activas.</Nota>}
          {memberships.map((m) => (
            <View key={m.id}>
              <Partes partes={[[getTierLabel(m.product), [
                `Desde ${formatDate(m.activated_at)}`, m.expires_at ? `Hasta ${formatDate(m.expires_at)}` : 'Sin vencimiento',
                m.price_paid ? `Pagó ${m.price_paid} ${m.currency}` : null,
              ].filter(Boolean).join('\n')]]} />
              <Discreto peligro label={`Desactivar ${getTierLabel(m.product)}`} onPress={() => desactivar(m)} />
            </View>
          ))}
          <Discreto label="Activar o cambiar una membresía" onPress={() => router.push(`/admin/membresias?userId=${userId}` as never)} />
        </Pliegue>
        <Pliegue titulo={`Cursos (${cursos.length})`}>
          {cursos.length === 0 ? <Nota>Sin cursos activos.</Nota> : (
            <Partes partes={cursos.map((c) => [c.course_id.replace(/_/g, ' '), c.expires_at ? `Hasta ${formatDate(c.expires_at)}` : 'Sin vencimiento'] as const)} />
          )}
        </Pliegue>
        <Pliegue titulo={`Cambios que le ha hecho el equipo (${auditLog.length})`}>
          {auditLog.length === 0 ? <Nota>Ninguno todavía.</Nota> : (
            <Partes partes={auditLog.map((e) => [leerCambio(e) ?? e.action.replace(/_/g, ' '), timeAgo(e.created_at)] as const)} />
          )}
        </Pliegue>
      </Pliegue>

      <MentorReviewDrawer task={reviewTask} visible={!!reviewTask} busy={reviewBusy} onClose={() => setReviewTask(null)} onSubmit={handleSubmitReview} />
    </Paso>
  );
}

const s = StyleSheet.create({
  cuerpo: { gap: 16, marginTop: 12 },
  dia: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 36 },
  texto: { flex: 1, fontFamily: Fonts.sans, fontSize: 16, lineHeight: 23, color: palette.ash },
  claro: { color: palette.ivory },
});
