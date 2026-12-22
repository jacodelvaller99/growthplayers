/**
 * La sesión — el mentor escribe o pega; se guarda solo y LLENAR LA FICHA la
 * reparte en las ocho partes. Preguntarle a la IA es otra vista de la MISMA
 * pantalla: así lo que se está escribiendo nunca se desmonta a medias.
 */

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';

import { ENV } from '@/app/config/env';
import { Boton, Campo, Cargando, Discreto, Lista, Marcar, Nota, Partes, Paso, Pliegue } from '@/components/admin/paso';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { useAdminRole } from '@/hooks/use-admin-role';
import { parseAIList, PLAN_PROMPT_TAIL } from '@/hooks/use-mentorship';
import { TOTAL_WEEKS } from '@/data/mentorship';
import { localDateKey } from '@/lib/utils';
import { logSilentError } from '@/lib/observability';
import { deskClientId, deskWeek, splitWeekSessions } from '@/lib/mentorDeskLogic';
import { mergeAutoPlan } from '@/lib/mentorDeskLogic';
import { fetchSessionDigests, type SessionDigestRow } from '@/lib/memory';
import { streamClientDesk, type ClientDeskContext, type CopilotTurn } from '@/lib/adminCopilot';
import { adminUpdateActionPlan, adminUpsertSessionNote } from '@/lib/admin/actions';
import {
  fetchUserDetail, fetchUserMentorship, fetchUserMemory,
  type AdminMentorshipSession, type UserMemoryBundle,
} from '@/lib/admin/queries';
import type { AdminUserDetail } from '@/lib/admin/types';
import { fetchUserExecution, updateTask, type ExecutionBundle, type MentorTask } from '@/lib/mentorExecution';
import { deriveStatus } from '@/lib/mentorExecutionLogic';
import { extractSection, splitList } from '@/lib/memoryLogic';

const PREGUNTAS = ['¿Qué confronto hoy?', 'Resume su semana', 'Dame tres preguntas para la sesión'];
// Última vez que se INTENTÓ auto-regenerar el briefing de cada cliente, en este
// módulo (sobrevive a remounts de la pantalla, se resetea al recargar la app).
// Sin este guard, cada vez que el mentor abre/cierra el Espacio dispara una
// llamada a IA — el auto-briefing (Fase 2 del ecosistema) no debe quemar
// tokens en cada remount, solo cuando de verdad hay novedades y hace rato que
// no se regenera.
const BRIEFING_REGEN_COOLDOWN_MS = 60 * 60 * 1000; // 1h
const briefingRegenAttempts = new Map<string, number>();
// Notas → resumen + briefing cuando el mentor deja de escribir este rato. No
// por tecla: cada pasada son 3 llamadas a IA.
const NOTES_SUMMARY_IDLE_MS = 20 * 1000;
const NOTES_SUMMARY_MIN_CHARS = 40;
const NOTES_PASTE_DELAY_MS = 2 * 1000;
const PASTE_MIN_CHARS = 200; // un salto así de grande en un solo cambio = pegó texto

// Mensaje honesto cuando falta EXPO_PUBLIC_AI_PROXY_URL — sin esto, el briefing
// y el plan con Norman caían a la simulación local (voz de Norman al cliente,
// sin estructura) y el usuario veía "reintenta" como si fuera un fallo
// transitorio, cuando en realidad es config faltante.
const AI_NOT_CONFIGURED = 'La IA no está configurada en este entorno (falta EXPO_PUBLIC_AI_PROXY_URL) — no es un fallo transitorio, no sirve reintentar.';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';
type NormalizedPlanItem = { text: string; week?: number | null; source?: string; done?: boolean };

// action_plan es jsonb heterogéneo (strings u objetos {title|task|text}) — mismo
// patrón de normalización que app/admin/usuarios/[id].tsx, duplicado aquí porque
// allá no está exportado (12 líneas — no vale la pena un módulo compartido por esto).
function planItemLabel(it: unknown): string {
  if (typeof it === 'string') return it;
  const o = it as { title?: string; task?: string; text?: string } | null;
  return o?.title ?? o?.task ?? o?.text ?? JSON.stringify(it);
}
function normalizePlan(arr: unknown[], week: number | null): NormalizedPlanItem[] {
  return arr.map((it) => {
    const o = (typeof it === 'object' && it ? it : {}) as { week?: number | null; source?: string; done?: boolean };
    return { text: planItemLabel(it), week: o.week ?? week, source: o.source ?? 'manual', done: Boolean(o.done) };
  });
}
// Copiloto de sesión (Fase 3 del plan — "reparte en los apartados"): si la
// respuesta trae un bloque ===ACCIONES=== (instrucción en buildClientDeskPrompt,
// lib/adminCopilot.ts), se parsea con los MISMOS extractSection/splitList que ya
// usa memorySummarizer — no se reinventa el parser. El texto mostrado en la
// burbuja se recorta antes del bloque: el mentor lee prosa, no la sintaxis del
// marcador.
function chatActions(fullText: string): string[] {
  return splitList(extractSection(fullText, 'ACCIONES'));
}
function chatDisplayText(fullText: string): string {
  return fullText.split(/===\s*ACCIONES\s*===/i)[0].trim();
}

/** Refleja localmente el resultado de un upsert exitoso — sin refetch. */
function mergeDeskSession(prev: AdminMentorshipSession[], week: number, text: string, id: string): AdminMentorshipSession[] {
  const cid = deskClientId(week);
  const idx = prev.findIndex((s) => s.client_id === cid);
  if (idx === -1) {
    return [{ id, week, session_date: localDateKey(new Date()), notes: text, action_plan: [], created_at: new Date().toISOString(), client_id: cid }, ...prev];
  }
  const next = [...prev];
  next[idx] = { ...next[idx], notes: text, id };
  return next;
}

export default function MentorDeskScreen() {
  const { id: userId, v } = useLocalSearchParams<{ id: string; v?: string }>();
  const router = useRouter();
  const { userId: adminId, state } = useLifeFlow();
  const role = useAdminRole();

  const [client, setClient] = useState<AdminUserDetail | null>(null);
  const [sessions, setSessions] = useState<AdminMentorshipSession[]>([]);
  const [execution, setExecution] = useState<ExecutionBundle>({ tasks: [], scores: null, reviews: [], prep: null });
  const [memory, setMemory] = useState<UserMemoryBundle>({ profile: null, summaries: [], briefing: null, notes: [] });
  const [loading, setLoading] = useState(true);
  const [vista, setVista] = useState<'sesion' | 'ia'>(v === 'ia' ? 'ia' : 'sesion');
  const [llenando, setLlenando] = useState(false);

  const [week, setWeek] = useState(1);
  const [text, setText] = useState('');
  const [saveState, setSaveState] = useState<SaveState>('idle');

  const [planBusy, setPlanBusy] = useState(false);
  const [planGenBusy, setPlanGenBusy] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planItemText, setPlanItemText] = useState('');
  const [taskBusy, setTaskBusy] = useState<string | null>(null);

  const [chatTurns, setChatTurns] = useState<CopilotTurn[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatStreaming, setChatStreaming] = useState(false);
  const [chatStreamText, setChatStreamText] = useState('');
  const [applyingChat, setApplyingChat] = useState(false);
  const [chatApplyError, setChatApplyError] = useState<string | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);

  // Semana visible en refs (no state) para que el autosave siempre lea la última
  // — un debounce/blur/unmount puede disparar después de que el usuario ya
  // cambió de semana o de pantalla.
  const weekRef = useRef(week);
  weekRef.current = week;
  const latestRef = useRef({ adminId, userId });
  latestRef.current = { adminId, userId };
  const clientNameRef = useRef<string | undefined>(undefined);
  clientNameRef.current = client?.name ?? undefined;
  const draftsRef = useRef<Map<number, string>>(new Map());
  const savedRef = useRef<Map<number, string>>(new Map());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef(false);
  const pendingRef = useRef<{ week: number; text: string } | null>(null);
  const summaryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const summaryJobRef = useRef<(() => void) | null>(null);
  const pendingSessionRef = useRef<string | null>(null);
  const summarizedRef = useRef<Map<string, string>>(new Map()); // sessionId → notas ya resumidas
  // Pegar una transcripción no debe esperar 20s: reparte casi de inmediato.
  const pastedRef = useRef(false);
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const [digests, setDigests] = useState<Map<string, SessionDigestRow>>(new Map());
  // El reparto en curso: LLENAR LA FICHA espera al mismo, no lanza otro.
  const splitRunRef = useRef<Promise<void> | null>(null);
  const [splitFailed, setSplitFailed] = useState(false);
  const autoSplitTriedRef = useRef<Set<string>>(new Set());

  // Ecosistema que se alimenta solo (Fase 2 del plan): el briefing YA NO
  // depende exclusivamente del clic manual en GENERAR. Si no existe, o si hay
  // un resumen del Memory OS más nuevo que el briefing guardado, se regenera
  // en segundo plano al abrir el Espacio — sin bloquear el paint, con cooldown
  // de 1h por cliente para no quemar tokens en cada remount. Declarado ANTES
  // de `load` (que lo llama) para poder listarlo en su dependency array.
  const maybeAutoRegenBriefing = useCallback(async (uid: string, mem: UserMemoryBundle, clientName?: string) => {
    if (!ENV.aiProxyUrl) return; // sin proxy, ni lo intenta — ver Fase 1 (fallback honesto)
    const latestSummaryAt = mem.summaries[0]?.created_at;
    const stale = !mem.briefing
      || (!mem.briefing.generated_at && !!latestSummaryAt)
      || (!!latestSummaryAt && !!mem.briefing.generated_at && new Date(latestSummaryAt) > new Date(mem.briefing.generated_at));
    if (!stale) return;
    const lastAttempt = briefingRegenAttempts.get(uid) ?? 0;
    if (Date.now() - lastAttempt < BRIEFING_REGEN_COOLDOWN_MS) return;
    briefingRegenAttempts.set(uid, Date.now());
    try {
      const { generateAdminBriefing } = await import('@/lib/memorySummarizer');
      const result = await generateAdminBriefing(uid, { userName: clientName });
      if (result && latestRef.current.userId === uid) {
        setMemory(await fetchUserMemory(uid));
      }
    } catch (e) {
      logSilentError('mentorDesk.autoBriefing', e);
    }
  }, []);

  const load = useCallback(async () => {
    if (!userId) return;
    // Cambio de cliente sin remount (misma pantalla, otro :id): nada del
    // cliente anterior — borradores por semana, copiloto, resumen pendiente —
    // puede quedar vivo, o se guardaría/resumiría en la ficha equivocada.
    draftsRef.current.clear();
    savedRef.current.clear();
    // El resumen pendiente del cliente anterior corre ya (va atado a SU uid).
    if (summaryTimerRef.current) { clearTimeout(summaryTimerRef.current); summaryJobRef.current?.(); }
    setChatTurns([]);
    const [detail, mentorship, exec, mem, digestRows] = await Promise.all([
      fetchUserDetail(userId),
      fetchUserMentorship(userId),
      fetchUserExecution(userId),
      fetchUserMemory(userId),
      fetchSessionDigests(userId),
    ]);
    setDigests(new Map(digestRows.map((d) => [d.session_id, d])));
    setClient(detail);
    setSessions(mentorship.sessions);
    setExecution(exec);
    setMemory(mem);
    // Igual que el dossier: sin protocolo iniciado en la app, la semana se
    // cuenta desde la primera sesión de mentoría (antes quedaba en 1 para siempre).
    const firstSession = mentorship.sessions.map((x) => x.session_date ?? x.created_at).filter(Boolean).sort()[0];
    const w = deskWeek(detail?.created_at || firstSession, mentorship.sessions);
    setWeek(w);
    weekRef.current = w;
    const { draft } = splitWeekSessions(mentorship.sessions, w);
    const loaded = draft?.notes ?? '';
    draftsRef.current.set(w, loaded);
    savedRef.current.set(w, loaded);
    setText(loaded);
    setLoading(false);
    void maybeAutoRegenBriefing(userId, mem, detail?.name);
  }, [userId, maybeAutoRegenBriefing]);

  useEffect(() => { load(); }, [load]);

  // Programa el resumen de las notas para cuando el mentor deje de escribir.
  // Todo va atado a `uid` capturado aquí, nunca al cliente en pantalla al
  // disparar: si el mentor cambió de cliente, el resumen sigue yendo al suyo.
  const scheduleNotesSummary = useCallback((uid: string, w: number, sessionId: string, notes: string, delayMs = NOTES_SUMMARY_IDLE_MS) => {
    if (summaryTimerRef.current) clearTimeout(summaryTimerRef.current);
    // Otra sesión (cambió de semana o de cliente): la pendiente no se pisa, corre ya.
    if (summaryJobRef.current && pendingSessionRef.current !== sessionId) summaryJobRef.current();
    pendingSessionRef.current = sessionId;
    if (!ENV.aiProxyUrl || notes.trim().length < NOTES_SUMMARY_MIN_CHARS) { summaryJobRef.current = null; return; }
    const userName = clientNameRef.current;
    const job = () => {
      summaryTimerRef.current = null;
      summaryJobRef.current = null;
      if (summarizedRef.current.get(sessionId) === notes) return;
      summarizedRef.current.set(sessionId, notes);
      briefingRegenAttempts.set(uid, Date.now());
      if (latestRef.current.userId === uid) setSplitFailed(false);
      splitRunRef.current = (async () => {
        try {
          const { summarizeMentorNotes } = await import('@/lib/memorySummarizer');
          const result = await summarizeMentorNotes(uid, notes, { sessionId, week: w, userName });
          if (!result) { // reintenta en la próxima pausa
            summarizedRef.current.delete(sessionId);
            if (latestRef.current.userId === uid) setSplitFailed(true);
            return;
          }
          // Los compromisos van solos al plan de esa semana (lo manual no se toca).
          const aId = latestRef.current.adminId;
          const sess = sessionsRef.current.find((sx) => sx.id === sessionId);
          if (aId && result.digest.commitments.length > 0) {
            const plan = mergeAutoPlan(normalizePlan(sess?.action_plan ?? [], w), result.digest.commitments, w);
            const res = await adminUpdateActionPlan({ adminId: aId, userId: uid, sessionId, actionPlan: plan });
            if (res.success && latestRef.current.userId === uid) {
              setSessions((prev) => prev.map((sx) => (sx.id === sessionId ? { ...sx, action_plan: plan } : sx)));
            }
          }
          if (latestRef.current.userId === uid) {
            setDigests((prev) => new Map(prev).set(sessionId, { session_id: sessionId, user_id: uid, week: w, ...result.digest }));
          }
          // El briefing nuevo llega después: la ficha no lo espera.
          void result.briefing.then(async (b) => {
            if (b && latestRef.current.userId === uid) setMemory(await fetchUserMemory(uid));
          });
        } catch (e) {
          summarizedRef.current.delete(sessionId);
          if (latestRef.current.userId === uid) setSplitFailed(true);
          logSilentError('mentorDesk.notesSummary', e);
        }
      })();
    };
    summaryJobRef.current = job;
    summaryTimerRef.current = setTimeout(job, delayMs);
  }, []);

  // Notas que ya estaban guardadas (pegadas antes del reparto, o desde Plaud)
  // nunca se repartían: el reparto solo corría al editar. Si la semana abierta
  // tiene notas y no tiene reparto, corre al abrirla — una vez por sesión.
  useEffect(() => {
    if (loading || !userId) return;
    const draft = splitWeekSessions(sessions, week).draft;
    if (!draft?.id || !draft.notes || digests.has(draft.id) || autoSplitTriedRef.current.has(draft.id)) return;
    autoSplitTriedRef.current.add(draft.id);
    scheduleNotesSummary(userId, week, draft.id, draft.notes, 0);
  }, [loading, userId, week, sessions, digests, scheduleNotesSummary]);

  const persist = useCallback(async (w: number, t: string): Promise<string | null> => {
    const { adminId: aId, userId: uId } = latestRef.current;
    if (!aId || !uId) return null;
    if (inFlightRef.current) { pendingRef.current = { week: w, text: t }; return null; }
    inFlightRef.current = true;
    if (weekRef.current === w) setSaveState('saving');
    try {
      const res = await adminUpsertSessionNote({ adminId: aId, userId: uId, week: w, text: t });
      if (!res.success || !res.sessionId) throw new Error(res.error ?? 'No se pudo guardar');
      savedRef.current.set(w, t);
      setSessions((prev) => mergeDeskSession(prev, w, t, res.sessionId!));
      if (weekRef.current === w) setSaveState('saved');
      scheduleNotesSummary(uId, w, res.sessionId, t, pastedRef.current ? NOTES_PASTE_DELAY_MS : NOTES_SUMMARY_IDLE_MS);
      pastedRef.current = false;
      return res.sessionId;
    } catch (e) {
      logSilentError('mentorDesk.autosave', e);
      if (weekRef.current === w) setSaveState('error');
      return null;
    } finally {
      inFlightRef.current = false;
      const pending = pendingRef.current;
      if (pending) { pendingRef.current = null; void persist(pending.week, pending.text); }
    }
  }, [scheduleNotesSummary]);

  // Flush al desmontar: si queda un cambio sin guardar (usuario cerró la
  // pestaña o navegó fuera durante el debounce), lo mandamos igual.
  // ponytail: fire-and-forget best-effort — si la red también se cae en ese
  // instante el delta se pierde; el upgrade es lib/offlineQueue con el mismo
  // upsert idempotente por client_id.
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      // Salió antes de los 20s de pausa: el resumen corre igual, ya.
      if (summaryTimerRef.current) { clearTimeout(summaryTimerRef.current); summaryJobRef.current?.(); }
      const w = weekRef.current;
      // Se quiere el valor MÁS RECIENTE del Map al desmontar, no uno capturado
      // en el momento del efecto — por eso .current se lee dentro del cleanup.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      const dirty = draftsRef.current.get(w) ?? '';
      // eslint-disable-next-line react-hooks/exhaustive-deps
      if (dirty !== (savedRef.current.get(w) ?? '')) {
        const { adminId: aId, userId: uId } = latestRef.current;
        if (aId && uId) void adminUpsertSessionNote({ adminId: aId, userId: uId, week: w, text: dirty }).catch(() => {});
      }
    };
  }, []);

  const deskContext: ClientDeskContext = useMemo(() => ({
    adminName: state.profile?.name,
    clientName: client?.name ?? 'el cliente',
    week,
    agenda: execution.prep ? [
      execution.prep.execution_state,
      ...execution.prep.said_would_do.map((x) => `Dijo que haría: ${x}`),
      ...execution.prep.actually_did.map((x) => `Hizo: ${x}`),
      ...(execution.prep.challenge ? [`Confrontar: ${execution.prep.challenge}`] : []),
      ...execution.prep.top_questions,
    ] : [],
    briefing: memory.briefing ? [
      ...(memory.briefing.summary ? [memory.briefing.summary] : []),
      ...(memory.briefing.suggested_mentorship_topics ?? []),
    ] : [],
    notesExcerpt: text.slice(0, 500),
  }), [state.profile?.name, client?.name, week, execution.prep, memory.briefing, text]);

  const openTasks = useMemo(
    () => execution.tasks.filter((t) => { const st = deriveStatus(t); return st !== 'completed' && st !== 'canceled'; }).slice(0, 8),
    [execution.tasks],
  );

  if (loading) return <Cargando />;
  // Sin fila para este id tras cargar: se dice, no se deja girando.
  if (!client) {
    return (
      <Paso titulo="No pudimos abrir este cliente." detalle="Puede ser la conexión, o que ya no lo atiendas.">
        <Boton label="INTENTAR DE NUEVO" onPress={() => { setLoading(true); load(); }} />
      </Paso>
    );
  }

  // ── Editor: autosave ──────────────────────────────────────────────────────
  const applyText = (next: string) => {
    if (next.length - text.length >= PASTE_MIN_CHARS) pastedRef.current = true;
    setText(next);
    draftsRef.current.set(week, next);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => { void persist(week, next); }, 1500);
  };
  const flushIfDirty = (w: number) => {
    const dirty = draftsRef.current.get(w) ?? '';
    if (dirty !== (savedRef.current.get(w) ?? '')) void persist(w, dirty);
  };
  const onBlurEditor = () => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    flushIfDirty(week);
  };
  const selectWeek = (w: number) => {
    if (w === week) return;
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    flushIfDirty(week);
    setWeek(w);
    weekRef.current = w;
    setSaveState('idle');
    const cached = draftsRef.current.get(w);
    if (cached !== undefined) {
      setText(cached);
    } else {
      const { draft } = splitWeekSessions(sessions, w);
      const loaded = draft?.notes ?? '';
      draftsRef.current.set(w, loaded);
      savedRef.current.set(w, loaded);
      setText(loaded);
    }
  };
  const retrySave = () => { void persist(week, draftsRef.current.get(week) ?? text); };

  // ── Plan de acción ────────────────────────────────────────────────────────
  const currentSessionId = splitWeekSessions(sessions, week).draft?.id ?? null;
  const currentPlan = normalizePlan(sessions.find((s) => s.id === currentSessionId)?.action_plan ?? [], week);

  const ensureSessionId = async (): Promise<string | null> => {
    if (currentSessionId) return currentSessionId;
    const { adminId: aId, userId: uId } = latestRef.current;
    if (!aId || !uId) return null;
    const t = draftsRef.current.get(week) ?? text;
    const res = await adminUpsertSessionNote({ adminId: aId, userId: uId, week, text: t });
    if (!res.success || !res.sessionId) return null;
    savedRef.current.set(week, t);
    setSessions((prev) => mergeDeskSession(prev, week, t, res.sessionId!));
    return res.sessionId;
  };
  const savePlanItems = async (sessionId: string, items: NormalizedPlanItem[]) => {
    const { adminId: aId, userId: uId } = latestRef.current;
    if (!aId || !uId) return;
    setPlanBusy(true);
    setPlanError(null);
    try {
      const res = await adminUpdateActionPlan({ adminId: aId, userId: uId, sessionId, actionPlan: items });
      if (!res.success) { setPlanError(res.error ?? 'No se pudo guardar el plan'); return; }
      setSessions((prev) => prev.map((sx) => (sx.id === sessionId ? { ...sx, action_plan: items } : sx)));
    } finally {
      setPlanBusy(false);
    }
  };
  const addPlanItem = async () => {
    const t = planItemText.trim();
    if (!t) return;
    const sessionId = await ensureSessionId();
    if (!sessionId) { setPlanError('No se pudo preparar la sesión.'); return; }
    await savePlanItems(sessionId, [...currentPlan, { text: t, week, source: 'manual', done: false }]);
    setPlanItemText('');
  };
  const togglePlanItem = (i: number) => {
    if (!currentSessionId) return;
    void savePlanItems(currentSessionId, currentPlan.map((p, j) => (j === i ? { ...p, done: !p.done } : p)));
  };
  const generatePlanWithNorman = async () => {
    const notes = (draftsRef.current.get(week) ?? text).trim();
    if (!notes || planGenBusy) return;
    setPlanGenBusy(true);
    setPlanError(null);
    if (!ENV.aiProxyUrl) {
      // Cortar ANTES de streamMentorResponse — sin esto caía a la simulación
      // local, parseAIList devolvía 0 ítems, y el mensaje decía "reintenta"
      // para un problema de config, no transitorio.
      setPlanError(AI_NOT_CONFIGURED);
      setPlanGenBusy(false);
      return;
    }
    try {
      const sessionId = await ensureSessionId();
      if (!sessionId) { setPlanError('No se pudo preparar la sesión.'); return; }
      const { streamMentorResponse } = await import('@/lib/mentor');
      const { makeMinimalContext } = await import('@/lib/memorySummarizer');
      const ctx = makeMinimalContext(client.name ?? undefined);
      const prompt =
        'A partir de estas NOTAS de la sesión de mentoría del cliente, construye su PLAN DE ACCIÓN para la próxima semana. ' +
        PLAN_PROMPT_TAIL + '\n\nNOTAS:\n' + notes;
      let out = '';
      await streamMentorResponse(ctx, prompt, [], (delta: string) => { out += delta; });
      const items = parseAIList(out).map((t) => ({ text: t, week, source: 'ia', done: false }));
      if (!items.length) { setPlanError('Norman no devolvió acciones — reintenta.'); return; }
      await savePlanItems(sessionId, [...currentPlan, ...items]);
    } catch (e) {
      logSilentError('mentorDesk.planGen', e);
      setPlanError('No se pudo generar el plan.');
    } finally {
      setPlanGenBusy(false);
    }
  };

  const toggleTask = async (task: MentorTask) => {
    if (!task.id || taskBusy) return;
    setTaskBusy(task.id);
    try {
      const ok = await updateTask(task.id, { status: 'completed', completed_at: new Date().toISOString() });
      if (ok) {
        setExecution((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === task.id ? { ...t, status: 'completed', completed_at: new Date().toISOString() } : t)),
        }));
      }
    } finally {
      setTaskBusy(null);
    }
  };

  // ── Llenar la ficha ───────────────────────────────────────────────────────
  const verFicha = (sessionId: string) =>
    router.push(`/admin/cliente/${userId}?v=ficha&s=${sessionId}&revisar=1` as never);
  const llenarFicha = async () => {
    if (llenando) return;
    setLlenando(true); setSplitFailed(false);
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    const notas = draftsRef.current.get(week) ?? text;
    while (inFlightRef.current) await new Promise((r) => setTimeout(r, 100)); // un autosave en vuelo termina primero
    const guardada = notas === (savedRef.current.get(week) ?? '') ? currentSessionId : null;
    const sessionId = guardada ?? await persist(week, notas);
    if (!sessionId) { setLlenando(false); return; } // el aviso de "no se guardó" ya está en pantalla
    // Ya repartida y sin cambios: no se vuelve a pagar ni se pisa lo corregido a mano.
    const lista = guardada && digests.has(sessionId) && !summaryJobRef.current;
    if (!lista && ENV.aiProxyUrl && notas.trim().length >= NOTES_SUMMARY_MIN_CHARS) {
      if (!summaryJobRef.current) scheduleNotesSummary(userId, week, sessionId, notas);
      if (summaryTimerRef.current) clearTimeout(summaryTimerRef.current);
      summaryJobRef.current?.();
      await splitRunRef.current;
      if (!summarizedRef.current.has(sessionId)) { setLlenando(false); return; } // falló: splitFailed lo dice
    }
    setLlenando(false);
    verFicha(sessionId);
  };

  // ── Copiloto de sesión ────────────────────────────────────────────────────
  const sendChat = async (t = chatInput) => {
    const clean = t.trim();
    if (!clean || chatStreaming) return;
    setChatInput('');
    const history = [...chatTurns, { role: 'user' as const, text: clean }];
    setChatTurns(history);
    setChatStreaming(true);
    setChatStreamText('');
    const controller = new AbortController();
    chatAbortRef.current = controller;
    let full = '';
    try {
      await streamClientDesk(deskContext, clean, chatTurns, (d) => { full += d; setChatStreamText(full); }, controller.signal);
    } catch { /* abort o error: conservamos el parcial */ }
    setChatTurns((prev) => [...prev, { role: 'assistant', text: full || 'La IA no respondió. Inténtalo de nuevo.' }]);
    setChatStreaming(false);
    setChatStreamText('');
    chatAbortRef.current = null;
  };

  // La IA propone acuerdos; el mentor decide con el botón. Nada se aplica solo.
  const sumarAlPlan = async (actions: string[]) => {
    if (applyingChat) return;
    setApplyingChat(true);
    setChatApplyError(null);
    try {
      const sessionId = await ensureSessionId();
      if (!sessionId) { setChatApplyError('No se pudo preparar la sesión.'); return; }
      await savePlanItems(sessionId, [
        ...currentPlan,
        ...actions.map((a) => ({ text: a, week, source: 'copilot', done: false })),
      ]);
      setVista('sesion');
    } finally {
      setApplyingChat(false);
    }
  };

  if (vista === 'ia') {
    const ultima = chatStreaming ? null : chatTurns.filter((x) => x.role === 'assistant').at(-1)?.text ?? null;
    const pregunta = chatTurns.filter((x) => x.role === 'user').at(-1)?.text;
    const respuesta = chatStreaming ? chatStreamText || 'Pensando…' : ultima;
    const acciones = ultima ? chatActions(ultima) : [];
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Paso
          titulo="¿Qué quieres saber?"
          volver={v === 'ia' ? true : () => setVista('sesion')}
          pie={role === 'mentor' ? <Nota>La IA no ve sus registros diarios ni su riesgo de irse: eso es solo de administración.</Nota> : null}>
          {respuesta ? (
            <>
              <Partes partes={[[pregunta ?? 'Respuesta', chatDisplayText(respuesta)]]} />
              {ultima && (
                <Boton
                  label="LLEVARLO A LA SESIÓN"
                  onPress={() => { const x = chatDisplayText(ultima); applyText(text ? `${text}\n\n${x}` : x); setVista('sesion'); }}
                />
              )}
              {acciones.length > 0 && (
                <Discreto
                  label={`Sumar ${acciones.length === 1 ? 'el acuerdo que propone' : `los ${acciones.length} acuerdos que propone`}`}
                  disabled={applyingChat}
                  onPress={() => { void sumarAlPlan(acciones); }}
                />
              )}
              {chatStreaming && <Discreto label="Detener" onPress={() => chatAbortRef.current?.abort()} />}
              {chatApplyError && <Nota error>{chatApplyError}</Nota>}
            </>
          ) : (
            <Lista items={PREGUNTAS.map((q) => ({ titulo: q, onPress: () => { void sendChat(q); } }))} />
          )}
          <Campo
            label={respuesta ? 'Pregúntale otra cosa' : 'O escríbelo'}
            value={chatInput}
            onChangeText={setChatInput}
            editable={!chatStreaming}
            returnKeyType="send"
            onSubmitEditing={() => { void sendChat(); }}
          />
          {!!chatInput.trim() && <Discreto label="Preguntar" disabled={chatStreaming} onPress={() => { void sendChat(); }} />}
          {chatTurns.length > 2 && (
            <Pliegue titulo="Lo que ya preguntaste">
              <Partes partes={chatTurns.slice(0, -2).map((x) => [x.role === 'user' ? 'Preguntaste' : 'Respondió', chatDisplayText(x.text)] as const)} />
            </Pliegue>
          )}
        </Paso>
      </KeyboardAvoidingView>
    );
  }

  const semanas = [week - 1, week + 1].filter((w) => w >= 1 && w <= TOTAL_WEEKS);
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Paso
        titulo={`Semana ${week}, hoy.`}
        detalle={client.name}
        pie={<Discreto label="Preguntarle a la IA" onPress={() => setVista('ia')} />}>
        <Campo
          label="Escribe o pega lo de la sesión"
          value={text}
          onChangeText={applyText}
          onBlur={onBlurEditor}
          editable={!llenando}
          placeholder="Escribe lo de la sesión: de qué hablaron, qué descubrió, a qué se comprometió…"
          multiline
          style={{ minHeight: 260 }}
        />
        {saveState === 'error'
          ? <><Nota error>No se guardó. Lo que escribiste sigue aquí.</Nota><Discreto label="Guardar de nuevo" onPress={retrySave} /></>
          : <Nota>{saveState === 'saving' ? 'Guardando…' : saveState === 'saved' ? 'Guardado' : 'Se guarda solo mientras escribes.'}</Nota>}
        <Boton label={llenando ? 'LLENANDO LA FICHA…' : 'LLENAR LA FICHA'} busy={llenando} disabled={!text.trim()} onPress={() => { void llenarFicha(); }} />
        {llenando && <Nota>Tarda menos de un minuto.</Nota>}
        {splitFailed && !llenando && (
          <>
            <Nota error>La IA no pudo leer la sesión. Tus notas están guardadas.</Nota>
            {currentSessionId && <Discreto label="Llenar la ficha a mano" onPress={() => verFicha(currentSessionId)} />}
          </>
        )}
        <Pliegue titulo="Los acuerdos de esta semana">
          {currentPlan.length + openTasks.length === 0 && <Nota>Aún no hay. Salen solos al llenar la ficha.</Nota>}
          <Marcar items={[
            ...currentPlan.map((p, i) => ({ key: `plan-${i}`, titulo: p.text, hecho: !!p.done, busy: planBusy, onPress: () => togglePlanItem(i) })),
            ...openTasks.map((x) => ({ key: `tarea-${x.id}`, titulo: x.title, detalle: 'Seguimiento', hecho: false, busy: taskBusy === x.id, onPress: () => { void toggleTask(x); } })),
          ]} />
          <Campo label="Agregar uno" value={planItemText} onChangeText={setPlanItemText} onSubmitEditing={() => { void addPlanItem(); }} />
          {!!planItemText.trim() && <Discreto label="Agregar" disabled={planBusy} onPress={() => { void addPlanItem(); }} />}
          <Discreto label={planGenBusy ? 'Proponiendo…' : 'Que Norman proponga el plan'} disabled={planGenBusy || !text.trim()} onPress={() => { void generatePlanWithNorman(); }} />
          {planError && <Nota error>{planError}</Nota>}
        </Pliegue>
        <Pliegue titulo="Es de otra semana">
          <Lista items={semanas.map((w) => ({ titulo: `Semana ${w}`, onPress: () => selectWeek(w) }))} />
        </Pliegue>
      </Paso>
    </KeyboardAvoidingView>
  );
}
