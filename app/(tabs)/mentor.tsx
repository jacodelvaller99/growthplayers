import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { sanitizeMentorText } from '@/lib/mentorSanitize';
import { AiConsentGate } from '@/components/AiConsentGate';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ChatBubble,
  MarkdownText,
  PremiumInput,
  screen,
  useScreen,
} from '@/components/polaris';
import EmptyState from '@/components/EmptyState';
import { ENV } from '@/app/config/env';
import { ACTIVE_MODULE } from '@/data/modules';
import { EASING_HOUSE, Fonts, palette, radii, spacing, typography } from '@/constants/theme';
import { alpha } from '@/constants/themeColors';
import { useToast } from '@/context/ToastContext';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { useMentorMemory } from '@/hooks/useMentorMemory';
import { useGestureSheet } from '@/hooks/use-gesture-sheet';
import { Aparece } from '@/components/Aparece';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useUserIntelligence } from '@/hooks/useUserIntelligence';
import { analytics } from '@/lib/analytics';
import { streamMentorResponse, type MentorContext, type MentorMode } from '@/lib/mentor';
import { tomarParaNorman } from '@/lib/metacognicion';
import { getTopConfrontationsForMentor } from '@/lib/confrontation';
import { buildMentorMemoryContext } from '@/lib/memory';
import { makeMinimalContext, summarizeConversation, updateProfileFromSummary } from '@/lib/memorySummarizer';
import { suggestTasksFromCommitments } from '@/lib/mentorExecution';
import { db, intel } from '@/lib/supabase';
import { groupChatDays, localDay, type ChatDay } from '@/lib/chatDays';
import { logSilentError } from '@/lib/observability';
import { computeStreak } from '@/lib/utils';
import { useWearableConnections, useWearableDaily } from '@/lib/wearables';
import type { CheckIn, MentorMessage } from '@/types/lifeflow';

// Dismiss del sheet de hilos relativo a la altura de pantalla, no al
// contenido real (varía con el número de conversaciones) — audit "Fluidez
// Polaris" §Fase 4 "06"+"08", mismo criterio que components/circle.tsx.
const THREADS_SHEET_DISMISS_DISTANCE = Dimensions.get('window').height;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Ata `promise` al AbortSignal del timeout de 45s. Sin esto, un cuelgue en
 * memoria/confrontaciones (llamadas de red sin guard propio, a diferencia de
 * la cadena de IA que sí tiene createStreamGuard) deja `isStreaming` en true
 * para siempre — el timeout dispara `controller.abort()` pero nadie escucha,
 * así que "escribiendo…" nunca se resuelve ni se muestra el toast de retry.
 */
function raceSignal<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    const err = new Error('Aborted'); err.name = 'AbortError';
    return Promise.reject(err);
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      const err = new Error('Aborted'); err.name = 'AbortError';
      reject(err);
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (v) => { signal.removeEventListener('abort', onAbort); resolve(v); },
      (e) => { signal.removeEventListener('abort', onAbort); reject(e); },
    );
  });
}

// El saludo sembrado en el estado (hooks/use-lifeflow.tsx) usaba jerga
// («protocolo», «instrucción operativa»). Se reescribe al pintar para que
// también cambie en las conversaciones ya guardadas en el dispositivo.
const LEGACY_GREETING = 'Estoy leyendo tu protocolo. Haz check-in y te devuelvo una instrucción operativa para hoy.';
// Avisos de fallo que antes se guardaban como si los dijera Norman: no se le reenvían.
const LEGACY_FAILURE = 'No pude completar la respuesta. Revisa tu conexión e inténtalo de nuevo.';
const INTERRUPTED = '\n\n(respuesta interrumpida)';
const GREETING = 'Haz tu check-in y te digo qué hacer hoy.';

function getOpeningMessage(params: {
  name: string;
  protocolDay: number;
  todayCheckIn: CheckIn | null;
  activeModuleTitle: string;
  recentCheckIns: CheckIn[];
}): string {
  const { name, protocolDay, todayCheckIn, activeModuleTitle, recentCheckIns } = params;
  const firstName = name.split(' ')[0] || name;

  // ── Pattern: 3+ consecutive high-stress days ────────────────────────────────
  const sorted = [...recentCheckIns].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  );
  const highStressStreak = sorted.slice(0, 5).filter((c) => c.stress >= 7).length;
  const lowEnergyStreak  = sorted.slice(0, 5).filter((c) => c.energy <= 4).length;

  if (highStressStreak >= 3) {
    return `Llevas ${highStressStreak} días con el sistema nervioso en modo amenaza, ${firstName}. Antes de cualquier contenido — ¿qué evento de hace ${highStressStreak + 1} días no has terminado de digerir? ¿Cuántas decisiones tienes pendientes, no las que tomaste — las que estás evitando?`;
  }
  if (lowEnergyStreak >= 3) {
    return `${lowEnergyStreak} días consecutivos con energía baja, ${firstName}. Esto no es cansancio — es carga acumulada sin descarga. ¿Cuándo fue la última vez que hiciste algo sin ningún propósito productivo? Empieza por eso.`;
  }

  // Day 1 special welcome — hooks identity from the first second
  if (protocolDay <= 1) {
    return `${firstName}. Llegaste. Esto no es un curso — es un espejo de alta definición. Aquí no te digo lo que quieres escuchar; te digo lo que necesitas ver. ¿Qué te trajo específicamente a este protocolo en este momento de tu vida? Esa respuesta es el punto de partida de todo.`;
  }

  // Milestone identity crystallization moments
  if (protocolDay === 7) {
    return `${firstName}. Una semana completa de lecturas. Ya no partes de suposiciones: tienes siete días de tu propio estado para mirar. Ahora la pregunta real: ¿qué has notado diferente en ti que todavía no le has dicho a nadie?`;
  }
  if (protocolDay === 14) {
    return `Dos semanas, ${firstName}. Ya tienes datos reales de tu sistema — no suposiciones, datos. Mira tu check-in promedio de esta quincena. ¿Qué patrón te sorprendió más? No lo que esperabas ver — lo que no esperabas.`;
  }
  if (protocolDay === 30) {
    return `Un mes completo, ${firstName}. Treinta días de datos, treinta días de decisiones, treinta días de construir quien eres en lugar de quien deberías ser. ¿Qué parte de ti de hace 30 días ya no existe?`;
  }
  if (protocolDay === 60) {
    return `${firstName}. Sesenta días. Eso ya no es motivación — eso es identidad. Ya no decides cada día si aparecer: apareces. ¿Qué quieres que sea automático en ti?`;
  }
  if (protocolDay === 90) {
    return `${firstName}. Noventa días. Eres una persona diferente. No diferente en lo que dices — diferente en lo que haces cuando nadie mira. Eso es el protocolo funcionando. Una sola pregunta: comparado con quien eras en el Día 1 — ¿cuál es la diferencia más importante que has ganado?`;
  }

  if (!todayCheckIn) {
    return `${firstName}, aún no has registrado tu check-in de hoy. Sin lectura del sistema, opero a ciegas. Tómate 2 minutos antes de avanzar — eso multiplica la calidad de cualquier decisión que tomemos juntos.`;
  }
  if (todayCheckIn.stress >= 8) {
    return `${firstName}, veo el estrés en ${todayCheckIn.stress}/10 hoy. Antes de cualquier acción, necesitamos reducir eso. El cortisol alto colapsa el pensamiento estratégico. ¿Qué está generando esa presión? Nómbralo.`;
  }
  if (todayCheckIn.energy <= 3) {
    return `Energía en ${todayCheckIn.energy}/10 hoy, ${firstName}. Eso cambia el protocolo. Enfoque mínimo viable: una acción de alto impacto, sin desperdiciar recurso cognitivo. ¿Cuál es tu prioridad número uno ahora?`;
  }
  return `Día ${protocolDay} del protocolo. Estás en ${activeModuleTitle}. Energía ${todayCheckIn.energy}/10, claridad ${todayCheckIn.clarity}/10 — condiciones para ejecutar. ¿En qué trabajamos hoy, ${firstName}?`;
}

// ─── Prompt shortcuts por módulo ──────────────────────────────────────────────
const BASE_PROMPTS: Array<{ label: string; icon: React.ComponentProps<typeof MaterialIcons>['name'] }> = [
  { label: 'Analiza mi estado', icon: 'psychology' },
  { label: 'Ordena mi día', icon: 'calendar-today' },
];

const MODULE_PROMPTS: Record<number, Array<{ label: string; icon: React.ComponentProps<typeof MaterialIcons>['name'] }>> = {
  0: [
    { label: '¿Qué cambia primero en mí con el Método?', icon: 'military-tech' },
    { label: '¿Qué hace diferente a alguien en el protocolo?', icon: 'play-arrow' },
  ],
  1: [
    { label: '¿Cuál es mi creencia que más me limita hoy?', icon: 'fitness-center' },
    { label: '¿Qué me diría mi versión de 5 años adelante?', icon: 'search' },
  ],
  2: [
    { label: '¿Qué emoción estoy evitando sentir ahora?', icon: 'bolt' },
    { label: 'Guíame con escritura terapéutica', icon: 'edit' },
  ],
  3: [
    { label: '¿Qué me está enseñando esta crisis?', icon: 'explore' },
    { label: '¿Cómo aplico C.A.D.A.V.R.A. hoy?', icon: 'hub' },
  ],
  4: [
    { label: '¿Cómo entro en Flow en los próximos 30 min?', icon: 'water' },
    { label: 'Protocolo de coherencia cardíaca ahora', icon: 'favorite' },
  ],
  5: [
    { label: '¿Cuál es la llave que más necesito abrir?', icon: 'vpn-key' },
    { label: '¿Mi relación con el dinero viene del miedo o del servicio?', icon: 'attach-money' },
  ],
  6: [
    { label: 'Ayúdame a planear mi semana', icon: 'calendar-today' },
    { label: '¿Qué actividad consume más tiempo sin impactar mis PERAS?', icon: 'hourglass-empty' },
  ],
  7: [
    { label: '¿Cuál relación necesita mi atención ahora?', icon: 'people' },
    { label: '¿Cómo sirvo mejor desde mis dones?', icon: 'volunteer-activism' },
  ],
};

// ─── Typing indicator ─────────────────────────────────────────────────────────
// Punto animado: pulso opacity+scale desde un único shared value, con stagger
// por índice. Mismo patrón withRepeat+withTiming que SkeletonBar (sin easing
// custom — sigue esa firma), gateado por useReducedMotion.
function TypingDot({ delay, reducedMotion }: { delay: number; reducedMotion: boolean }) {
  const pulse = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) { pulse.value = 1; return; }
    pulse.value = withDelay(delay, withRepeat(withTiming(1, { duration: 450 }), -1, true));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: 0.3 + pulse.value * 0.7,
    transform: [{ scale: 1 + pulse.value * 0.35 }],
  }));

  return <Animated.View style={[styles.dot, animStyle]} />;
}

function TypingBubble({ text }: { text: string }) {
  const reducedMotion = useReducedMotion();
  return (
    <View
      style={styles.typingBubble}
      accessibilityLabel="Norman está escribiendo"
      accessibilityLiveRegion="polite">
      {text ? (
        <MarkdownText text={sanitizeMentorText(text)} style={styles.typingText} />
      ) : (
        <View style={styles.dotsRow}>
          <TypingDot delay={0} reducedMotion={reducedMotion} />
          <TypingDot delay={150} reducedMotion={reducedMotion} />
          <TypingDot delay={300} reducedMotion={reducedMotion} />
        </View>
      )}
    </View>
  );
}

// Modos explícitos de Norman (afinan el foco de la sesión; null = adaptativo).
const MENTOR_MODES: { key: MentorMode; label: string }[] = [
  { key: 'diagnosis',      label: 'Diagnóstico' },
  { key: 'decision',       label: 'Decisión' },
  { key: 'accountability', label: 'Cuentas' },
  { key: 'reflection',     label: 'Reflexión' },
  { key: 'metacognition',  label: 'Cómo pienso' },
];

// "Analizo en base a" — qué recibe Norman
const BASIS_ITEMS: Array<{ icon: React.ComponentProps<typeof MaterialIcons>['name']; label: string }> = [
  { icon: 'event-available', label: 'Tus últimos check-ins' },
  { icon: 'explore', label: 'Tu Norte' },
  { icon: 'favorite', label: 'Tu biometría del día (si hay wearable)' },
  { icon: 'history', label: 'Lo que has compartido antes' },
];
function BasisRows() {
  return (
    <>
      {BASIS_ITEMS.map((item) => (
        <View key={item.label} style={styles.basisRow}>
          <MaterialIcons name={item.icon} size={13} color={palette.smoke} />
          <Text style={styles.basisRowText}>{item.label}</Text>
        </View>
      ))}
    </>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────
function MentorScreenInner() {
  const sc = useScreen();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { initialPrompt, modo } = useLocalSearchParams<{ initialPrompt?: string; modo?: string }>();
  const {
    state,
    todayCheckIn,
    protocolDay,
    averages,
    addMentorMessages,
    loadMoreMentorMessages,
    userId,
  } = useLifeFlow();

  // ── Intelligence Engine hooks ──────────────────────────────────────────────
  const { intelligence } = useUserIntelligence(userId);
  const { addMemory, searchMemories } = useMentorMemory(userId);

  // ── Memory OS: resume la sesión al SALIR de la pantalla (throttled) ──────────
  // Ref-mirror para leer el estado más reciente desde el cleanup de useFocusEffect
  // sin closures obsoletos. Solo resume si hay ≥4 turnos nuevos del operador.
  const lastSummarizedRef = useRef(0);
  const sessionRef = useRef({ messages: [] as MentorMessage[], uid: '', name: '', role: '' });
  useEffect(() => {
    sessionRef.current = {
      messages: state.mentorMessages,
      uid: userId ?? '',
      name: state.profile.name,
      role: state.profile.role,
    };
  });
  useFocusEffect(
    useCallback(
      () => () => {
        const { messages, uid, name, role } = sessionRef.current;
        if (!uid) return;
        const userTurns = messages.filter((m) => m.role === 'user').length;
        // Umbral 2 (antes 4): sesiones cortas con compromisos reales no se perdían
        // —ya disparamos en blur, pero el throttle alto las dejaba sin sintetizar.
        if (userTurns - lastSummarizedRef.current < 2) return;
        lastSummarizedRef.current = userTurns;
        const turns = messages.slice(-12).map((m) => ({ role: m.role, text: m.text }));
        const ctx = makeMinimalContext(name, role);
        void summarizeConversation(uid, ctx, turns, 'chat').then((parsed) => {
          if (parsed) {
            void updateProfileFromSummary(uid, ctx, parsed);
            // Norman propone tareas (ai_suggested) desde los compromisos detectados.
            void suggestTasksFromCommitments(uid, parsed.commitments);
          }
        });
      },
      [],
    ),
  );

  // ── Wearable hooks ─────────────────────────────────────────────────────────
  const { connections } = useWearableConnections();
  const { today: latestWearable } = useWearableDaily(3);
  const wearableProvider = connections.find((c) => c.is_active)?.provider ?? null;

  const { showToast } = useToast();
  const reducedMotion = useReducedMotion();
  const [input, setInput]               = useState('');
  const [mentorMode, setMentorMode]     = useState<MentorMode | null>(null);
  // El modo que trajo «Seguirlo con Norman» dura esa visita; el que elige la persona, no se toca.
  const modoPrestado = useRef(false);
  useFocusEffect(useCallback(() => () => {
    if (modoPrestado.current) { modoPrestado.current = false; setMentorMode(null); }
  }, []));
  const [isStreaming, setIsStreaming]   = useState(false);
  // Controla la petición de streaming en curso para poder cancelarla / hacer timeout.
  const abortRef = useRef<AbortController | null>(null);
  // Distingue timeout del sistema vs cancelación del usuario (feedback distinto).
  const timedOutRef = useRef(false);
  // ponytail: memoria + confrontaciones no cambian de un mensaje al siguiente —
  // se piden al abrir la pantalla y se reusan 5 min, en vez de esperar ~14
  // consultas antes de CADA respuesta. Si hace falta más fresco, bajar el TTL.
  const normanCtxRef = useRef<{ uid: string; at: number; p: Promise<[Awaited<ReturnType<typeof buildMentorMemoryContext>>, Awaited<ReturnType<typeof getTopConfrontationsForMentor>> | null]> } | null>(null);
  const loadNormanContext = useCallback(() => {
    const uid = userId ?? '';
    const c = normanCtxRef.current;
    if (c && c.uid === uid && Date.now() - c.at < 300_000) return c.p;
    const p = Promise.all([
      buildMentorMemoryContext(uid),
      uid ? getTopConfrontationsForMentor(uid, 2).catch(() => null) : Promise.resolve(null),
    ]);
    normanCtxRef.current = { uid, at: Date.now(), p };
    return p;
  }, [userId]);
  useEffect(() => { if (userId) void loadNormanContext(); }, [userId, loadNormanContext]);
  const [streamingText, setStreamingText] = useState('');
  const [pendingUserMsg, setPendingUserMsg] = useState<MentorMessage | null>(null);
  const [loadingMore, setLoadingMore]   = useState(false);
  const [hasMoreMessages, setHasMoreMessages] = useState(() => state.mentorMessages.length >= 50);

  // "Analizo en base a" — qué recibe Norman (plegable)
  const [showBasis, setShowBasis] = useState(false);
  // Tras el primer turno del operador: consultas rápidas plegadas, modos en un selector.
  const [modesOpen, setModesOpen] = useState(false);

  // Threads state
  const [showThreads, setShowThreads] = useState(false);
  const [threads, setThreads] = useState<ChatDay[]>([]);
  // Salto a un día del historial: carga hacia atrás hasta ese día y desplaza ahí.
  const [jumpDay, setJumpDay] = useState<string | null>(null);
  const jumpingRef = useRef(false); // suprime el auto-scroll al final mientras se salta
  const threadYRef = useRef(0);
  // Sheet gesto-driven (audit "Fluidez Polaris" §Fase 4) — la animación de
  // apertura/cierre la maneja el hook, el <Modal> solo controla el montaje.
  const { pan: threadsPan, sheetStyle: threadsSheetStyle, open: openThreadsSheet, close: closeThreadsSheet } =
    useGestureSheet(THREADS_SHEET_DISMISS_DISTANCE, () => setShowThreads(false));
  useEffect(() => {
    if (showThreads) openThreadsSheet();
  }, [showThreads, openThreadsSheet]);

  const loadThreads = async () => {
    if (!userId) return;
    try {
      // ponytail: últimos 1000 mensajes; más atrás no aparece en la lista (paginar si hace falta).
      const { data } = await db.messages()
        .select('role, content, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(1000);
      if (data) setThreads(groupChatDays(data as { role: string; content: string; created_at: string }[]));
    } catch (e) { logSilentError('mentor.loadChatDays', e); }
  };

  const jumpToDay = async (day: string) => {
    closeThreadsSheet();
    if (!userId) return;
    jumpingRef.current = true;
    try {
      // Cuántos mensajes hay desde el inicio de ese día (local) hasta hoy.
      const [y, m, d] = day.split('-').map(Number);
      const { count } = await db.messages()
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .gte('created_at', new Date(y, m - 1, d).toISOString());
      let loaded = state.mentorMessages.length;
      let more = hasMoreMessages;
      while (more && loaded < (count ?? 0)) {
        more = await loadMoreMentorMessages(loaded);
        loaded += 50;
      }
      setHasMoreMessages(more);
      setJumpDay(day);
    } catch (e) {
      jumpingRef.current = false;
      logSilentError('mentor.jumpToDay', e);
    }
  };

  const scrollRef = useRef<ScrollView>(null);
  // Flag to track auto-send from quick chips (set after submit is defined)

  // Opening message — recomputes when check-in loads (async from Supabase)
  const openingMessage = useMemo(
    () =>
      getOpeningMessage({
        name:              state.profile.name,
        protocolDay,
        todayCheckIn,
        activeModuleTitle: ACTIVE_MODULE.title,
        recentCheckIns:    state.checkIns
          .slice()
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
          .slice(0, 7),
      }),
    // recompute once todayCheckIn arrives from Supabase (was null at mount)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [todayCheckIn?.date, protocolDay, state.checkIns.length],
  );

  // Commitment primer — shown as a second opening bubble, rotating by week
  const commitmentPrimer = useMemo(() => {
    const firstName = state.profile.name.split(' ')[0] || state.profile.name;
    if (protocolDay <= 7) {
      return `Una pregunta antes de empezar, ${firstName}. Si no pudieras fallar y nadie te juzgara — ¿qué estarías construyendo diferente en tu vida ahora mismo? No me des la respuesta que crees que deberías dar. Dame la real.`;
    }
    if (protocolDay <= 14) {
      return `¿Qué has notado diferente en ti desde que comenzaste el protocolo? No lo que has hecho — lo que eres diferente. Eso es lo que me importa rastrear contigo.`;
    }
    if (protocolDay <= 21) {
      return `Semana tres, ${firstName}. Las primeras dos semanas son adrenalina. Esta es donde se filtra quien realmente quiere cambiar. ¿Qué hábito del protocolo ya se siente natural?`;
    }
    if (protocolDay <= 30) {
      return `¿Cuál es el obstáculo interno que más aparece cuando intentas avanzar, ${firstName}? No el externo — el tuyo. Ese es el que vale la pena nombrar.`;
    }
    if (protocolDay <= 60) {
      const week = Math.floor((protocolDay - 30) / 7) % 4;
      const prompts = [
        `${firstName}, ¿qué está en tu cabeza antes de que empiece a operar contigo hoy?`,
        `¿Qué decisión has estado postergando esta semana, ${firstName}? Solo una.`,
        `¿Dónde está tu energía puesta esta semana? ¿Coincide con tus prioridades reales?`,
        `${firstName}, ¿qué es lo que más te está costando sostener del protocolo?`,
      ];
      return prompts[week];
    }
    if (protocolDay <= 90) {
      const week = Math.floor((protocolDay - 60) / 7) % 4;
      const endgamePrompts = [
        `${firstName}, estás en el último tramo. ¿Qué parte de ti de hace 60 días todavía aparece cuando hay presión?`,
        `¿Qué harás diferente cuando esto termine, ${firstName}? No el plan — la persona.`,
        `En el día 90 vas a mirar atrás. ¿Qué quieres que ya sea automático en ti para ese momento?`,
        `${firstName}, ¿cuál es la promesa que te hiciste al inicio que todavía no has cumplido del todo?`,
      ];
      return endgamePrompts[week];
    }
    return `${firstName}. Noventa días completados. ¿Cuál es el siguiente nivel que ya estás diseñando?`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [protocolDay]);

  // Norman ilimitado — el gate de 3 mensajes se quitó (decisión del dueño,
  // loop Norman Capuozzo F4). `userMsgCount` sigue vivo: alimenta el
  // messageCount/session_msg_count que ya se registraban.
  const userMsgCount = useMemo(
    () => state.mentorMessages.filter((m) => m.role === 'user').length,
    [state.mentorMessages],
  );

  // Mensajes a mostrar = persistidos + mensaje de usuario pendiente
  const displayMessages = useMemo(() => {
    if (pendingUserMsg) return [...state.mentorMessages, pendingUserMsg];
    return state.mentorMessages;
  }, [state.mentorMessages, pendingUserMsg]);
  const hasUserTurn = useMemo(() => displayMessages.some((m) => m.role === 'user'), [displayMessages]);
  // Sin ai-proxy la cadena de IA no existe y Norman responde en simulación local.
  const aiLive = !!ENV.aiProxyUrl;

  // Ref-guarded: cada delta del stream SSE llamaba a esto sin cancelar el
  // timer anterior — decenas de timers apilados por respuesta causaban jitter
  // visible. Uno solo vivo a la vez.
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollToBottom = (animated = true) => {
    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = setTimeout(() => {
      scrollTimerRef.current = null;
      scrollRef.current?.scrollToEnd({ animated });
    }, 80);
  };
  useEffect(() => () => {
    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
  }, []);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMoreMessages) return;
    setLoadingMore(true);
    try {
      const gotMore = await loadMoreMentorMessages(state.mentorMessages.length);
      setHasMoreMessages(gotMore);
    } finally {
      setLoadingMore(false);
    }
  };

  // ── Submit ──────────────────────────────────────────────────────────────────
  const submit = async (text = input) => {
    const clean = text.trim();
    // El ref y no solo el estado: con doble toque el segundo llega antes del redibujado.
    if (!clean || isStreaming || abortRef.current) return;
    const controller = new AbortController();
    abortRef.current = controller;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    analytics.chatMessage(clean.length);
    setInput('');
    jumpingRef.current = false; // al escribir, el chat vuelve a seguir el final

    const userMsg: MentorMessage = {
      id:        `u-${Date.now()}`,
      role:      'user',
      text:      clean,
      createdAt: new Date().toISOString(),
    };

    setPendingUserMsg(userMsg);
    setStreamingText('');
    setIsStreaming(true);
    scrollToBottom();

    // AbortController + timeout: permite cancelar y evita que una respuesta
    // colgada deje el chat bloqueado indefinidamente.
    timedOutRef.current = false;
    const timeoutId = setTimeout(() => {
      timedOutRef.current = true;
      controller.abort();
    }, 45_000); // 45s tope

    let fullText = '';
    try {
      const streak = computeStreak(state.checkIns);
      const sovereignScore = Math.round(
        (averages.energy + averages.clarity + (10 - averages.stress) + averages.sleep) / 4 * 100,
      );
      const tier =
        sovereignScore >= 750 ? 'Maestro'
        : sovereignScore >= 500 ? 'Soberano'
        : sovereignScore >= 200 ? 'Mercader'
        : 'Explorador';

      // ── Step 1: Semantic memory search + narrative memory (parallel) ──────
      // raceSignal: ninguna de estas 3 llamadas tiene guard propio (a diferencia
      // de streamMentorResponse) — sin esto, un cuelgue aquí ignora el timeout
      // de 45s y "escribiendo…" nunca se resuelve.
      // La búsqueda semántica tiene tope de 1,2 s: si el servicio de embeddings
      // está lento o caído, Norman responde sin ella en vez de hacer esperar.
      const memoriesPromise = raceSignal(
        Promise.race([
          searchMemories(clean, 3),
          new Promise<Awaited<ReturnType<typeof searchMemories>>>((r) => setTimeout(() => r([]), 1200)),
        ]),
        controller.signal,
      );
      const contextPromise = raceSignal(loadNormanContext(), controller.signal);

      // ── Step 2: Build context with Intelligence fields ─────────────────────
      const relevantMemories = await memoriesPromise;
      const [clientMemory, topConfrontations] = await contextPromise;

      // Dynamic module progress (based on completed lessons)
      const activeModLessons = ACTIVE_MODULE.lessons.length;
      const activeModCompleted = ACTIVE_MODULE.lessons.filter(
        (l) => (state.completedLessons ?? []).includes(l.id)
      ).length;
      const activeModProgress = activeModLessons > 0
        ? Math.round((activeModCompleted / activeModLessons) * 100)
        : 0;

      const ctx: MentorContext = {
        userName:             state.profile.name,
        role:                 state.profile.role,
        totalDays:            protocolDay,
        streak,
        sovereignScore,
        tier,
        activeModuleTitle:    ACTIVE_MODULE.title,
        activeModuleProgress: activeModProgress,
        northStar:            state.northStar,
        todayCheckIn,
        recentCheckIns:       state.checkIns
          .slice()
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
          .slice(0, 14),
        messageCount:         userMsgCount,
        mode:                 mentorMode ?? undefined,
        completedTasks:       Object.values(state.completedTasks ?? {}).map((t) => ({
          lessonId:    t.lessonId,
          lessonTitle: t.title,
          keyResponse: t.responses ? Object.values(t.responses)[0] : undefined,
        })),
        // Intelligence Engine enrichment
        engagementScore:  intelligence.engagement_score,
        churnRisk:        intelligence.churn_risk,
        churnRiskLabel:   intelligence.churn_risk_label,
        anomalyType:      intelligence.anomaly_type,
        nextAction:       intelligence.next_action,
        cohortLabel:      intelligence.cohort_label,
        relevantMemories: relevantMemories.map((m) => ({
          content:     m.content,
          memory_type: m.memory_type,
          importance:  m.importance,
          similarity:  m.similarity,
        })),
        clientMemory,
        topConfrontations,
        // Biometric enrichment (wearable)
        biometricProvider:  wearableProvider,
        biometricReadiness: latestWearable?.recovery_score ?? null,
        biometricHrv:       latestWearable?.hrv_ms ?? null,
        biometricRestingHr: latestWearable?.resting_hr ?? null,
        biometricAnomaly:   intelligence.anomaly_type?.startsWith('biometric') ? intelligence.anomaly_type : null,
      };

      const history = state.mentorMessages
        .filter((m) => m.text !== LEGACY_FAILURE && m.text !== '…')
        .slice(-10)
        .map((m) => ({ role: m.role, text: m.text.replace(INTERRUPTED, '') }));

      // ── Step 3: Stream response ────────────────────────────────────────────
      const limpia = await streamMentorResponse(ctx, clean, history, (delta) => {
        fullText += delta;
        setStreamingText(fullText);
        scrollToBottom(false);
      // Con proxy configurado, si la IA falla se dice: nunca una frase fija que parezca de Norman.
      }, controller.signal, !ENV.aiProxyUrl);
      // Se acabó el tiempo, o se detuvo sin una sola palabra: no es una respuesta.
      if (controller.signal.aborted && (timedOutRef.current || !fullText.trim())) throw new Error('interrumpida');
      if (limpia) fullText = limpia; // lo que se guarda va filtrado

      const mentorMsg: MentorMessage = {
        id:        `m-${Date.now()}`,
        role:      'mentor',
        text:      fullText,
        createdAt: new Date().toISOString(),
      };

      // ── Step 4: Persist messages ───────────────────────────────────────────
      await addMentorMessages(userMsg, mentorMsg);

      // ── Step 5: Save conversation to mentor_conversations (fire & forget) ──
      if (userId) {
        intel.conversations()
          .insert([
            { user_id: userId, role: 'user',      content: clean },
            { user_id: userId, role: 'assistant', content: fullText },
          ])
          .then(({ error }: { error: unknown }) => {
            if (error) console.warn('[Mentor] save conversation:', error);
          });
      }

      // ── Step 6: Save user message as memory (fire & forget) ───────────────
      // Only messages with meaningful content (addMemory handles threshold)
      addMemory(clean, undefined, undefined, {
        module: ACTIVE_MODULE.title,
        session_msg_count: userMsgCount,
      }).catch(() => { /* silent */ });

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (err) {
      const aborted = controller.signal.aborted || (err as Error)?.name === 'AbortError';
      console.warn('[Mentor] streaming interrumpido:', aborted ? 'cancelado/timeout' : err);

      if (!fullText.trim()) {
        // Falló antes de cualquier respuesta → no perdemos lo que
        // escribió: devolvemos su texto al input para que pueda reenviarlo.
        setInput(clean);
        // Si fue timeout del sistema (no cancelación del usuario), se dice:
        // el silencio se lee como "se tragó mi mensaje".
        if (timedOutRef.current) {
          showToast('El mentor tardó demasiado. Tu mensaje sigue en el campo — reintenta.', 'warning');
        } else if (!aborted) {
          showToast('Norman no pudo responder. Tu mensaje sigue en el campo: revisa tu conexión y reintenta.', 'warning');
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        }
      } else {
        // Se cortó con texto a medias: guardamos el mensaje y lo que alcanzó a decir.
        const mentorMsg: MentorMessage = {
          id:        `m-${Date.now()}`,
          role:      'mentor',
          text:      `${sanitizeMentorText(fullText.trim())}${INTERRUPTED}`,
          createdAt: new Date().toISOString(),
        };
        try { await addMentorMessages(userMsg, mentorMsg); } catch { /* noop */ }
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    } finally {
      clearTimeout(timeoutId);
      abortRef.current = null;
      setPendingUserMsg(null);
      setStreamingText('');
      setIsStreaming(false);
      scrollToBottom();
    }
  };

  // ── Cancelar el streaming en curso ──────────────────────────────────────────
  const cancelStream = () => {
    abortRef.current?.abort();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  // ── Perf: memoizamos los cómputos derivados del thread y los handlers de
  // los chips para no regenerar arrays/funciones en cada paint del padre.
  // (Reduce jank cuando el stream va escribiendo y dispara re-render alto-freq.)
  const quickPrompts = useMemo(
    () => [...BASE_PROMPTS, ...(MODULE_PROMPTS[ACTIVE_MODULE.order] ?? [])],
    [],
  );
  const handlePromptPress = useCallback((label: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    submit(label);
    // submit es un closure mutable (lee state actualizado); intencionalmente
    // sin deps — no queremos recrear este callback en cada render del thread.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const promptPressStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      styles.prompt,
      pressed && { opacity: 0.75, transform: [{ scale: 0.97 }] },
    ],
    [],
  );

  // ── Auto-send prompt from home screen quick chips ───────────────────────────
  // Placed after `submit` so it's available in closure without TDZ error
  // Depende del parámetro y no del montaje: la pestaña queda viva, y lo que se
  // mandaba con Norman ya abierto se perdía. Al enviarlo se limpia, para poder
  // mandar lo mismo otra vez.
  // El envío usa el `submit` vigente al dispararse: con `modo`, el elegido ya cuenta.
  const submitRef = useRef(submit);
  useEffect(() => { submitRef.current = submit; });
  useEffect(() => {
    if (!initialPrompt && !modo) return;
    if (modo === 'metacognition') { modoPrestado.current = true; setMentorMode('metacognition'); }
    const timer = setTimeout(() => {
      router.setParams({ initialPrompt: undefined, modo: undefined });
      const texto = initialPrompt ?? tomarParaNorman();
      if (texto) submitRef.current(texto);
    }, 800);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt, modo]);

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <KeyboardAvoidingView
      style={sc.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      // Pestaña sin header de stack: la vista arranca en y=0, así que el KAV no
      // necesita offset (insets.top dejaba un hueco del alto del notch sobre el teclado).
      keyboardVerticalOffset={0}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[sc.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }, styles.content]}
        showsVerticalScrollIndicator={false}
        bounces
        overScrollMode="never"
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => { if (!jumpingRef.current) scrollToBottom(false); }}>
        <View style={styles.metaRow}>
          <Text style={styles.metaTitle} accessibilityRole="header">NORMAN · MENTOR IA</Text>
          <View style={styles.metaRight}>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                loadThreads();
                setShowThreads(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Ver historial de chats"
              hitSlop={8}
              style={({ pressed }) => [styles.chatsBtn, pressed && styles.chatsBtnPressed]}>
              <Text style={styles.chatsBtnText}>CHATS</Text>
            </Pressable>
          </View>
        </View>

        {/* ── Message Thread ── */}
        {displayMessages.length > 0 && (
          <>
            {hasMoreMessages && (
              <Pressable
                onPress={handleLoadMore}
                disabled={loadingMore}
                accessibilityRole="button"
                accessibilityLabel="Cargar mensajes anteriores"
                style={({ pressed }) => [
                  styles.loadMoreBtn,
                  pressed && { opacity: 0.7 },
                  loadingMore && { opacity: 0.5 },
                ]}>
                {loadingMore ? (
                  <ActivityIndicator size="small" color={palette.goldText} />
                ) : (
                  <>
                    <MaterialIcons name="history" size={14} color={palette.goldText} />
                    <Text style={styles.loadMoreText}>CARGAR MENSAJES ANTERIORES</Text>
                  </>
                )}
              </Pressable>
            )}
            <View style={styles.thread} onLayout={(e) => { threadYRef.current = e.nativeEvent.layout.y; }}>
              {displayMessages.map((message, i) => {
                const bubble = (
                  <ChatBubble key={message.id} role={message.role}>
                    {message.text === LEGACY_GREETING ? GREETING : message.role === 'mentor' ? sanitizeMentorText(message.text) : message.text}
                  </ChatBubble>
                );
                // Ancla del salto: primer mensaje del día elegido en el historial.
                const isAnchor = jumpDay !== null && localDay(message.createdAt) === jumpDay
                  && (i === 0 || localDay(displayMessages[i - 1].createdAt) !== jumpDay);
                if (!isAnchor) return bubble;
                return (
                  <View
                    key={message.id}
                    onLayout={(e) => {
                      scrollRef.current?.scrollTo({ y: Math.max(0, threadYRef.current + e.nativeEvent.layout.y - 16), animated: true });
                      setJumpDay(null);
                    }}>
                    {bubble}
                  </View>
                );
              })}
              {isStreaming && <TypingBubble text={streamingText} />}
            </View>
            {!isStreaming && !hasUserTurn && <View style={styles.promptGrid}>{quickPrompts.slice(0, 3).map((p) => (
              <Pressable key={p.label} accessibilityRole="button" accessibilityLabel={p.label} onPress={() => handlePromptPress(p.label)} style={promptPressStyle}>
                <Text style={styles.promptText}>{p.label}</Text>
              </Pressable>
            ))}</View>}
          </>
        )}

        {displayMessages.length === 0 && !isStreaming && (
          <>
            <View style={styles.thread}>
              <ChatBubble role="mentor">{openingMessage}</ChatBubble>
              {commitmentPrimer ? (
                <ChatBubble role="mentor">{commitmentPrimer}</ChatBubble>
              ) : null}
            </View>
        {/* ── Para empezar: solo con la conversación vacía, tres ideas ── */}
        {!hasUserTurn && (
          <View style={styles.promptGrid}>
            {quickPrompts.slice(0, 3).map((p) => (
              <Pressable
                key={p.label}
                accessibilityRole="button"
                accessibilityLabel={p.label}
                onPress={() => handlePromptPress(p.label)}
                style={promptPressStyle}>
                <Text style={styles.promptText}>{p.label}</Text>
              </Pressable>
            ))}
          </View>
        )}
          </>
        )}
      </ScrollView>

      {/* ── Threads Modal ── */}
      <Modal visible={showThreads} transparent animationType="none" onRequestClose={closeThreadsSheet}>
        <View style={styles.threadsOverlay}>
          <Animated.View style={[styles.threadsSheet, threadsSheetStyle]}>
            <GestureDetector gesture={threadsPan}>
              <View style={styles.threadsHandleRow}>
                <View style={styles.threadsHandle} />
              </View>
            </GestureDetector>
            <View style={styles.threadsHeader}>
              <Text style={styles.threadsTitle}>HISTORIAL DE CHATS</Text>
              <Pressable
                onPress={closeThreadsSheet}
                accessibilityRole="button"
                accessibilityLabel="Cerrar"
                style={({ pressed }) => [styles.threadsClose, pressed && styles.threadsClosePressed]}>
                <MaterialIcons name="close" size={20} color={palette.ash} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.basisInSheet}>
        {/* ── Qué ve Norman: plegado por defecto ── */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Qué ve Norman"
                accessibilityHint="Muestra qué datos tuyos recibe Norman"
                accessibilityState={{ expanded: showBasis }}
                onPress={() => setShowBasis((v) => !v)}
                style={styles.basisToggle}>
                <MaterialIcons name="visibility" size={13} color={palette.ash} />
                <Text style={styles.basisToggleText}>QUÉ VE NORMAN</Text>
                <MaterialIcons
                  name={showBasis ? 'expand-less' : 'expand-more'}
                  size={16}
                  color={palette.smoke}
                />
              </Pressable>
              {showBasis ? (
                <Aparece
                  entering={FadeIn.duration(160).easing(Easing.bezier(...EASING_HOUSE))}
                  exiting={reducedMotion ? undefined : FadeOut.duration(120).easing(Easing.bezier(...EASING_HOUSE))}
                  style={styles.basisList}>
                  <Text style={styles.noCheckin}>
                    {todayCheckIn
                      ? `Hoy: energía ${todayCheckIn.energy}/10 · claridad ${todayCheckIn.clarity}/10 · estrés ${todayCheckIn.stress}/10`
                      : 'Aún no hay lectura de hoy.'}
                  </Text>
                  <BasisRows />
                </Aparece>
              ) : null}
      
      
              </View>
              {threads.length === 0 ? (
                <EmptyState
                  icon="chat-bubble-outline"
                  title="Sin conversaciones guardadas"
                  body="Cuando hables con Norman, cada día de conversación quedará aquí para volver a él."
                />
              ) : (
                threads.map(t => {
                  const [y, m, d] = t.day.split('-').map(Number);
                  const dateLabel = new Date(y, m - 1, d).toLocaleDateString('es-CO', {
                    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
                  });
                  return (
                  <Pressable
                    key={t.day}
                    onPress={() => jumpToDay(t.day)}
                    accessibilityRole="button"
                    accessibilityLabel={`${dateLabel}: ${t.title}`}
                    accessibilityHint="Abre la conversación de ese día"
                    style={({ pressed }) => [styles.threadRow, pressed && styles.threadRowPressed]}>
                    <MaterialIcons name="chat-bubble-outline" size={16} color={palette.goldText} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.threadTitle} numberOfLines={1}>
                        {t.title}
                      </Text>
                      <Text style={styles.threadDate}>
                        {dateLabel} · {t.count} {t.count === 1 ? 'mensaje' : 'mensajes'}
                      </Text>
                    </View>
                    <MaterialIcons name="chevron-right" size={16} color={palette.smoke} />
                  </Pressable>
                  );
                })
              )}
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>

      {/* ── Divulgación de IA (persistente, requisito App Store) ──
          FIJA sobre el campo de escribir: en la cabecera se iba con el scroll
          y en el teléfono el chat abre ya desplazado — nunca se veía. */}
      <View
        style={[styles.aiDisclosure, { maxWidth: sc.isDesktop ? 960 : sc.isTablet ? 720 : 430 }]}
        accessibilityRole="text">
        <MaterialIcons name="smart-toy" size={14} color={palette.ash} />
        <Text style={styles.aiDisclosureText}>
          {aiLive ? 'Norman es un mentor de IA. No sustituye atención médica ni psicológica.' : 'Modo demostración: respuestas de ejemplo. Norman es un mentor de IA y no sustituye atención médica ni psicológica.'}
        </Text>
      </View>

      {/* ── Selector de modo ── */}
      <View style={[styles.modeRow, { maxWidth: sc.isDesktop ? 960 : sc.isTablet ? 720 : 430 }]}>
        {!modesOpen ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Modo ${MENTOR_MODES.find((m) => m.key === mentorMode)?.label ?? 'adaptativo'}. Cambiar modo`}
            accessibilityState={{ expanded: false }}
            hitSlop={6}
            onPress={() => setModesOpen(true)}
            style={({ pressed }) => [styles.modeChip, styles.modeChipCompact, pressed && styles.modeChipPressed]}>
            <Text style={styles.modeChipText}>
              Cómo te acompaña Norman · {MENTOR_MODES.find((m) => m.key === mentorMode)?.label ?? 'Adaptativo'}
            </Text>
            <MaterialIcons name="expand-less" size={16} color={palette.smoke} />
          </Pressable>
        ) : MENTOR_MODES.map((m) => {
          const active = mentorMode === m.key;
          return (
            <Pressable
              key={m.key}
              accessibilityRole="button"
              accessibilityLabel={`Modo ${m.label}${active ? ' activo' : ''}`}
              hitSlop={6}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                modoPrestado.current = false;
                setMentorMode(active ? null : m.key);
                setModesOpen(false);
              }}
              style={({ pressed }) => [
                styles.modeChip,
                active && styles.modeChipActive,
                pressed && styles.modeChipPressed,
              ]}>
              <Text style={[styles.modeChipText, active && styles.modeChipTextActive]}>{m.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* App Review 1.4.1: los consejos de bienestar de Norman llevan sus fuentes a un toque. */}
      <Text
        onPress={() => router.push('/legal/fuentes' as never)}
        accessibilityRole="link"
        style={styles.sourcesLine}>
        Norman es una IA, no un profesional de la salud · <Text style={styles.sourcesLink}>Fuentes médicas</Text>
      </Text>

      {/* ── Input Bar ── */}
      <View style={[styles.inputBar, { paddingBottom: insets.bottom + spacing.md, maxWidth: sc.isDesktop ? 960 : sc.isTablet ? 720 : 430 }]}>
        <PremiumInput
          value={input}
          onChangeText={setInput}
          placeholder="Escríbele a Norman…"
          style={styles.input}
          onSubmitEditing={() => submit()}
          returnKeyType="send"
          editable={!isStreaming}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isStreaming ? 'Detener respuesta' : 'Enviar mensaje'}
          style={({ pressed }) => [
            styles.sendButton,
            pressed && { opacity: 0.8, transform: [{ scale: 0.95 }] },
          ]}
          onPress={() => (isStreaming ? cancelStream() : submit())}>
          <MaterialIcons
            name={isStreaming ? 'stop' : 'arrow-forward'}
            size={24}
            color={palette.goldText}
          />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // Rediseño: cabecera de una línea
  metaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    minHeight: 44,
  },
  // N-6: el oro se gana — en esta pantalla solo la flecha de enviar lo lleva.
  sourcesLine: { alignSelf: 'center', textAlign: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.xs, fontFamily: Fonts.sans, fontSize: 12, color: palette.smoke },
  sourcesLink: { color: palette.goldText, textDecorationLine: 'underline' },
  metaTitle: { color: palette.goldText, fontFamily: Fonts.display, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  metaRight: { alignItems: 'center', flexDirection: 'row', gap: spacing.lg },
  metaStatus: { color: palette.smoke, fontFamily: Fonts.display, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  metaStatusDemo: { color: palette.ash },
  content: {
    // paddingBottom is set dynamically via insets.bottom + 24
  },
  chatsBtn: { minHeight: 44, justifyContent: 'center' },
  chatsBtnText: {
    fontFamily: Fonts.display,
    fontSize: 11,
    color: palette.ash,
    letterSpacing: 1.5,
  },
  chatsBtnPressed: {
    opacity: 0.75,
    transform: [{ scale: 0.97 }],
  },
  threadsOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  threadsSheet: {
    backgroundColor: palette.graphite,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderTopWidth: 1,
    borderColor: palette.line,
    maxHeight: '70%',
    paddingBottom: 32,
  },
  // Zona de agarre del gesto — 44pt de alto aunque el handle visual sea chico.
  threadsHandleRow: { alignItems: 'center', justifyContent: 'center', height: 44 },
  threadsHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: palette.line },
  threadsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: palette.line,
  },
  threadsTitle: {
    fontFamily: Fonts.display,
    fontSize: 13,
    color: palette.ivory,
    letterSpacing: 2,
  },
  threadsClose: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44,
  },
  threadsClosePressed: {
    opacity: 0.7,
    transform: [{ scale: 0.9 }],
  },
  threadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: palette.lineSoft,
  },
  threadRowPressed: {
    opacity: 0.7,
  },
  threadTitle: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: palette.ivory,
  },
  threadDate: {
    fontSize: 11,
    color: palette.smoke,
    marginTop: 2,
  },

  // AI disclosure (persistente)
  aiDisclosure: {
    alignSelf: 'center',
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  aiDisclosureText: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 16,
    color: palette.ash,
  },

  // Context card
  noCheckin: {
    ...typography.mono,
    color: palette.smoke,
  },
  basisToggle: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
    minHeight: 44, // la fila de texto medía ~16px: área táctil mínima
  },
  basisToggleText: {
    ...typography.label,
    color: palette.ash,
    flex: 1,
    fontSize: 11,
  },
  basisList: {
    gap: spacing.xs,
  },
  basisRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  basisRowText: {
    ...typography.body,
    color: palette.ash,
    fontSize: 13,
  },

  // Memory summary card

  // Quick prompts
  // Canvas: respuestas de un toque como botones de contorno, no una lista.
  promptGrid: {
    gap: 10,
    marginTop: spacing.xl,
  },
  prompt: {
    alignSelf: 'flex-start',
    borderColor: palette.lineHard,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    maxWidth: '100%',
    minHeight: 48,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  basisInSheet: { gap: spacing.xs, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: palette.line },
  promptPressed: {
    backgroundColor: 'rgba(255, 200, 4, 0.08)',
    borderColor: palette.gold,
  },
  promptText: {
    color: palette.ivory,
    fontFamily: Fonts.sans,
    fontSize: 16,
    lineHeight: 22,
  },

  // Load more
  loadMoreBtn: {
    alignItems: 'center',
    alignSelf: 'center',
    borderColor: palette.line,
    borderRadius: radii.sm,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
    minHeight: 48,
    minWidth: 120,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  loadMoreText: {
    ...typography.label,
    color: palette.goldText,
    fontSize: 11,
    letterSpacing: 1,
  },

  // Thread
  thread: {
    gap: spacing.md,
  },

  // Typing bubble
  typingBubble: {
    alignSelf: 'flex-start',
    maxWidth: '88%',
    paddingVertical: spacing.sm,
  },
  // Igual que ChatBubble de Norman: la respuesta no cambia de voz al terminar.
  typingText: {
    color: palette.ivory,
    fontFamily: Fonts.displayRegular,
    fontWeight: '400',
    fontSize: 20,
    lineHeight: 28,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 4,
  },
  dot: {
    backgroundColor: palette.gold,
    borderRadius: 4,
    height: 8,
    width: 8,
  },

  // Empty state
  emptyCard: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xxl,
  },
  emptyTitle: {
    ...typography.section,
    color: palette.ash,
  },
  emptyBody: {
    ...typography.body,
    color: palette.smoke,
    fontSize: 13,
    textAlign: 'center',
  },

  // Selector de modo
  modeRow: {
    alignSelf: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'center',
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.lg,
    width: '100%',
  },
  modeChip: { borderColor: palette.line,
    borderRadius: 999,
    borderWidth: 1,
    // paddingHorizontal bajó de 12 a 10 para darle sitio a modeChipText a 11pt
    // (piso duro del proyecto) sin achicar la fuente en 4 columnas.
    paddingHorizontal: 10, minHeight: 44, justifyContent: 'center' },
  modeChipCompact: { alignItems: 'center', flexDirection: 'row', gap: spacing.xs },
  modeChipActive: {
    backgroundColor: palette.gold,
    borderColor: palette.gold,
  },
  modeChipPressed: {
    opacity: 0.75,
    transform: [{ scale: 0.97 }],
  },
  modeChipText: {
    ...typography.label,
    color: palette.ash,
    fontSize: 11,
    letterSpacing: 0.5,
  },
  modeChipTextActive: {
    color: palette.ink,
  },

  // Input bar
  inputBar: {
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: palette.black,
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    width: '100%',
  },
  input: {
    backgroundColor: 'transparent',
    borderBottomColor: palette.line,
    borderBottomWidth: 1,
    borderRadius: 0,
    borderWidth: 0,
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 17,
    minHeight: 52,
    paddingHorizontal: 0,
  },
  sendButton: {
    alignItems: 'center',
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  sendButtonDisabled: {
    backgroundColor: palette.charcoal,
  },
});


export default function MentorScreen() {
  return (
    <AiConsentGate>
      <MentorScreenInner />
    </AiConsentGate>
  );
}
