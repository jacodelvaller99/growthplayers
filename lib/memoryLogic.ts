/**
 * memoryLogic — lógica PURA del Memory OS (sin IO, sin React, sin Supabase).
 *
 * Vive aparte de `lib/memory.ts` (que hace IO) para poder testear la síntesis del
 * perfil, el parseo de resúmenes y el ensamblado de contexto sin arrastrar el cliente.
 *
 * Reglas clave:
 *  - El perfil vivo SINTETIZA, no acumula ruido: dedup + caps por campo (anti-bloat).
 *  - El parser tolera salida malformada de Norman (degradación elegante).
 *  - `clientSafeProfile` quita lo clínico/áspero para la vista de apoyo del cliente.
 */
import { SESSION_TOPICS, type SessionTopic } from '@/data/sessionTopics';

// ─── Tipos ──────────────────────────────────────────────────────────────────────
export interface Commitment {
  id: string;
  text: string;
  created_at?: string;
  completed_at?: string;
  source?: string;
}

export interface MemoryProfile {
  user_id?: string;
  identity_summary?: string | null;
  current_goal?: string | null;
  transformation_goal?: string | null;
  business_context?: string | null;
  recurring_blockers?: string[];
  emotional_patterns?: string[];
  decision_style?: string | null;
  current_risks?: string[];
  recent_wins?: string[];
  commitments_open?: Commitment[];
  commitments_completed?: Commitment[];
  mentorship_focus?: string | null;
  preferred_language_style?: string | null;
  relationship_context?: Record<string, unknown>;
  health_energy_context?: Record<string, unknown>;
  updated_at?: string;
}

export interface ParsedSummary {
  summary: string;
  key_topics: string[];
  commitments: string[];
  unresolved_questions: string[];
  emotional_tone: string;
  suggested_next_focus: string;
}

export interface MemorySummaryRow extends ParsedSummary {
  id?: string;
  user_id?: string;
  source_type?: 'chat' | 'mentorship' | 'plaud' | 'manual' | 'aggregate' | 'wellness';
  source_id?: string | null;
  created_at?: string;
}

export interface MemorySnippet {
  content: string;
  memory_type?: string;
  importance?: number;
  similarity?: number;
}

export interface AssembledMentorMemory {
  synopsis: string;
  openCommitments: string[];
  recentWins: string[];
  recurringBlockers: string[];
  openLoops: string[];
  nextFocus: string | null;
  relevantMemories: MemorySnippet[];
}

// ─── Caps (anti-bloat) ────────────────────────────────────────────────────────────
const CAP = {
  blockers: 6,
  patterns: 6,
  risks: 6,
  // 8 confundía dos límites distintos: cuánto entra al PROMPT de Norman (ya
  // acotado aparte a 4 en `assembleMentorMemory`) y cuánto dura un logro antes
  // de desaparecer para siempre de "MIS AVANCES" del cliente. El camino del
  // héroe pide que esos momentos "perduren" — 20 les da meses de vida real
  // sin que el perfil crezca sin límite.
  wins: 20,
  commitmentsCompleted: 25,
  text: 600, // longitud máx. de campos de texto sintetizados
} as const;

// ─── Helpers ──────────────────────────────────────────────────────────────────────
function clean(s: unknown): string {
  return typeof s === 'string' ? s.trim() : '';
}

/** Une listas de strings, deduplica (case-insensitive), prioriza `incoming` y capea. */
function mergeStrings(existing: unknown, incoming: unknown, cap: number): string[] {
  const toArr = (v: unknown): string[] =>
    Array.isArray(v) ? v.map(clean).filter(Boolean) : [];
  const merged: string[] = [];
  const seen = new Set<string>();
  for (const item of [...toArr(incoming), ...toArr(existing)]) {
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
    if (merged.length >= cap) break;
  }
  return merged;
}

/** Texto: `incoming` pisa si trae contenido; si no, conserva `existing`. Capa longitud. */
function pickText(existing: unknown, incoming: unknown): string | null {
  const inc = clean(incoming);
  if (inc) return inc.slice(0, CAP.text);
  const ex = clean(existing);
  return ex ? ex.slice(0, CAP.text) : null;
}

function asCommitments(v: unknown): Commitment[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((c): Commitment | null => {
      if (typeof c === 'string') {
        const text = clean(c);
        return text ? { id: text.toLowerCase().slice(0, 80), text } : null;
      }
      if (c && typeof c === 'object') {
        const obj = c as Record<string, unknown>;
        const text = clean(obj.text);
        if (!text) return null;
        return {
          id: clean(obj.id) || text.toLowerCase().slice(0, 80),
          text,
          created_at: clean(obj.created_at) || undefined,
          completed_at: clean(obj.completed_at) || undefined,
          source: clean(obj.source) || undefined,
        };
      }
      return null;
    })
    .filter((c): c is Commitment => c !== null);
}

// ─── 1. mergeMemoryProfile — síntesis acumulativa pero acotada ───────────────────
/**
 * Mezcla el perfil existente con la actualización propuesta por Norman.
 * - Texto: la actualización pisa si trae contenido.
 * - Listas: unión deduplicada y capeada (lo nuevo primero).
 * - Compromisos: cualquier id presente en `incoming.commitments_completed` (o con
 *   `completed_at`) se MUEVE de open→completed; los demás se conservan abiertos.
 * No toca `updated_at` (lo sella la capa IO).
 */
export function mergeMemoryProfile(
  existing: MemoryProfile | null | undefined,
  incoming: Partial<MemoryProfile> | null | undefined,
): MemoryProfile {
  const ex: MemoryProfile = existing ?? {};
  const inc: Partial<MemoryProfile> = incoming ?? {};

  // Compromisos: construir el set de "completados" (por id) a partir de ambos lados.
  const exOpen = asCommitments(ex.commitments_open);
  const incOpen = asCommitments(inc.commitments_open);
  const exDone = asCommitments(ex.commitments_completed);
  const incDone = asCommitments(inc.commitments_completed);

  const doneById = new Map<string, Commitment>();
  for (const c of [...exDone, ...incDone]) doneById.set(c.id, c);
  // open que llegan ya con completed_at → pasan a done
  for (const c of [...exOpen, ...incOpen]) {
    if (c.completed_at && !doneById.has(c.id)) doneById.set(c.id, c);
  }

  const openById = new Map<string, Commitment>();
  for (const c of [...incOpen, ...exOpen]) {
    if (doneById.has(c.id)) continue;
    if (!openById.has(c.id)) openById.set(c.id, c);
  }

  const completed = Array.from(doneById.values()).slice(-CAP.commitmentsCompleted);

  return {
    identity_summary:        pickText(ex.identity_summary, inc.identity_summary),
    current_goal:            pickText(ex.current_goal, inc.current_goal),
    transformation_goal:     pickText(ex.transformation_goal, inc.transformation_goal),
    business_context:        pickText(ex.business_context, inc.business_context),
    decision_style:          pickText(ex.decision_style, inc.decision_style),
    mentorship_focus:        pickText(ex.mentorship_focus, inc.mentorship_focus),
    preferred_language_style: pickText(ex.preferred_language_style, inc.preferred_language_style),
    recurring_blockers:      mergeStrings(ex.recurring_blockers, inc.recurring_blockers, CAP.blockers),
    emotional_patterns:      mergeStrings(ex.emotional_patterns, inc.emotional_patterns, CAP.patterns),
    current_risks:           mergeStrings(ex.current_risks, inc.current_risks, CAP.risks),
    recent_wins:             mergeStrings(ex.recent_wins, inc.recent_wins, CAP.wins),
    commitments_open:        Array.from(openById.values()),
    commitments_completed:   completed,
    relationship_context:    { ...(ex.relationship_context ?? {}), ...(inc.relationship_context ?? {}) },
    health_energy_context:   { ...(ex.health_energy_context ?? {}), ...(inc.health_energy_context ?? {}) },
  };
}

// ─── Parsers de bloques etiquetados `===CLAVE===` (reusados por summarizer) ──────
/** Extrae el cuerpo de una sección `===LABEL=== … ` hasta la próxima sección o el fin. */
export function extractSection(text: string, label: string): string {
  const re = new RegExp(
    `===\\s*${label}\\s*===([\\s\\S]*?)(?:===\\s*[A-ZÁÉÍÓÚÑ]+\\s*===|$)`,
    'i',
  );
  const m = clean(text).match(re);
  return m ? m[1].trim() : '';
}

/** Convierte un bloque en lista: líneas `- item` o una sola línea separada por comas. */
export function splitList(raw: string): string[] {
  const r = clean(raw);
  if (!r) return [];
  const lines = r
    .split('\n')
    .map((l) => l.replace(/^[\s]*[-•*]\s?/, '').trim())
    .filter(Boolean);
  if (lines.length === 1 && lines[0].includes(',') && !/[.!?]$/.test(lines[0])) {
    return lines[0].split(',').map((s) => s.trim()).filter(Boolean);
  }
  return lines;
}

// ─── Temas fijos de sesión ───────────────────────────────────────────────────
const fold = (t: string) =>
  t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Lo que devolvió el modelo → temas de la lista cerrada (máx. 3, sin repetir). Lo que no calza se descarta. */
export function matchSessionTopics(raw: string[]): SessionTopic[] {
  const out: SessionTopic[] = [];
  for (const r of raw) {
    const f = fold(r);
    if (!f) continue;
    const hit = SESSION_TOPICS.find((t) => fold(t) === f)
      ?? SESSION_TOPICS.find((t) => f.includes(fold(t)) || fold(t).includes(f));
    if (hit && !out.includes(hit)) out.push(hit);
    if (out.length === 3) break;
  }
  return out;
}

/** Cuenta los temas fijos en un conjunto de resúmenes, de mayor a menor. */
export function countSessionTopics(
  summaries: { key_topics?: string[] | null }[],
): { topic: SessionTopic; count: number }[] {
  const n = new Map<SessionTopic, number>();
  for (const s of summaries) {
    for (const t of new Set(s.key_topics ?? [])) {
      if ((SESSION_TOPICS as readonly string[]).includes(t)) n.set(t as SessionTopic, (n.get(t as SessionTopic) ?? 0) + 1);
    }
  }
  return [...n].map(([topic, count]) => ({ topic, count })).sort((a, b) => b.count - a.count);
}

/** Temas del periodo contra el periodo anterior (mismo largo), de mayor a menor. */
export function topicTrend(
  current: { key_topics?: string[] | null }[],
  previous: { key_topics?: string[] | null }[],
): { topic: SessionTopic; count: number; prev: number }[] {
  const prev = new Map(countSessionTopics(previous).map((t) => [t.topic, t.count]));
  return countSessionTopics(current).map((t) => ({ ...t, prev: prev.get(t.topic) ?? 0 }));
}

export const PERIODOS = [
  { id: 'semana', dias: 7 }, { id: 'mes', dias: 30 }, { id: 'anio', dias: 365 },
] as const;
export type Periodo = (typeof PERIODOS)[number]['id'];

export interface TemaHablado {
  topic: SessionTopic;
  /** Quiénes lo trajeron (ids). Vacío = tema de base, todavía sin repetirse. */
  personas: string[];
  /** De qué periodo salió: si la semana no alcanza, se completa con el mes o el año. */
  de: Periodo | 'base';
}

const DE_LA_MENTORIA = ['plaud', 'mentorship'];

/**
 * Los tres temas de la semana, del mes y del año. Se ordenan por cuántas PERSONAS
 * los traen, no por sesiones: así alguien con cinco sesiones no impone el suyo.
 * Un tema cuenta desde dos personas. Siempre salen tres: lo que falta se completa
 * con el periodo más largo y, al final, con temas de base. Sin chats con Norman.
 */
export function temasHablados(
  resumenes: { user_id: string; source_type: string; key_topics?: string[] | null; created_at: string }[],
  internas: ReadonlySet<string>,
  ahora = Date.now(),
): Record<Periodo, TemaHablado[]> {
  const sesiones = resumenes.filter((r) => DE_LA_MENTORIA.includes(r.source_type) && !internas.has(r.user_id));
  const propios = PERIODOS.map(({ id, dias }) => {
    const desde = ahora - dias * 86_400_000;
    const por = new Map<SessionTopic, Set<string>>();
    for (const r of sesiones) {
      if (!(new Date(r.created_at).getTime() >= desde)) continue;
      for (const t of SESSION_TOPICS) if (r.key_topics?.includes(t)) por.set(t, (por.get(t) ?? new Set()).add(r.user_id));
    }
    return [...por].filter(([, p]) => p.size > 1).sort((a, b) => b[1].size - a[1].size)
      .map(([topic, p]): TemaHablado => ({ topic, personas: [...p], de: id }));
  });
  const base = SESSION_TOPICS.filter((t) => t !== 'Duelo y pérdidas').map((topic): TemaHablado => ({ topic, personas: [], de: 'base' }));
  const tres = (n: number) => {
    const out: TemaHablado[] = [];
    for (const t of [...propios.slice(n).flat(), ...base]) if (out.length < 3 && !out.some((x) => x.topic === t.topic)) out.push(t);
    return out;
  };
  return { semana: tres(0), mes: tres(1), anio: tres(2) };
}

export interface Conteo { mentorias: number; personas: number }
export interface ConteoHablado extends Conteo {
  acuerdos: number;
  preguntas: number;
  /** Mentorías del periodo anterior del mismo largo. `null` en el año: no se lee más atrás. */
  antes: number | null;
  /** Los 12 temas, del más hablado al menos; los que no salieron van en cero. */
  temas: (Conteo & { topic: SessionTopic; antes: number | null })[];
  /** Mentorías que no tocaron ninguno de los 12 temas. */
  sinTema: number;
}

type SesionContable = {
  user_id: string; created_at: string; key_topics?: string[] | null;
  commitments?: string[] | null; unresolved_questions?: string[] | null;
};

/** El día en Colombia: una mentoría de las 8 p. m. ya es «mañana» en UTC. */
const diaDe = (f: string) => (f.length <= 10 ? f : new Date(new Date(f).getTime() - 5 * 3_600_000).toISOString().slice(0, 10));

/**
 * Cuánto se habló en las mentorías. Una persona en un día es UNA mentoría: la grabación
 * y la ficha del mismo encuentro no se suman dos veces. Solo cifras, ningún texto.
 */
export function conteoHablado(sesiones: SesionContable[], periodo: Periodo, ahora = Date.now()): ConteoHablado {
  const largo = PERIODOS.find((p) => p.id === periodo)!.dias * 86_400_000;
  type Una = { quien: string; temas: Set<string>; acuerdos: number; preguntas: number };
  const entre = (desde: number, hasta: number): Una[] => {
    const por = new Map<string, Una>();
    for (const r of sesiones) {
      const t = new Date(r.created_at).getTime();
      if (!(t > desde && t <= hasta)) continue;
      // Sin cuenta, dos personas pueden llevar la misma etiqueta: ahí cada grabación cuenta aparte.
      const k = `${r.user_id}|${r.user_id.startsWith('plaud:') ? r.created_at : diaDe(r.created_at)}`;
      const una = por.get(k) ?? { quien: r.user_id, temas: new Set<string>(), acuerdos: 0, preguntas: 0 };
      r.key_topics?.forEach((x) => una.temas.add(x));
      una.acuerdos = Math.max(una.acuerdos, r.commitments?.length ?? 0);
      una.preguntas = Math.max(una.preguntas, r.unresolved_questions?.length ?? 0);
      por.set(k, una);
    }
    return [...por.values()];
  };
  const contar = (l: Una[]): Conteo => ({ mentorias: l.length, personas: new Set(l.map((x) => x.quien)).size });
  const son = entre(ahora - largo, ahora);
  const previas = periodo === 'anio' ? null : entre(ahora - 2 * largo, ahora - largo);
  return {
    ...contar(son),
    acuerdos: son.reduce((n, x) => n + x.acuerdos, 0),
    preguntas: son.reduce((n, x) => n + x.preguntas, 0),
    antes: previas && previas.length,
    temas: SESSION_TOPICS
      .map((topic) => ({ topic, ...contar(son.filter((x) => x.temas.has(topic))), antes: previas && previas.filter((x) => x.temas.has(topic)).length }))
      .sort((a, b) => b.mentorias - a.mentorias || b.personas - a.personas),
    sinTema: son.filter((x) => !SESSION_TOPICS.some((t) => x.temas.has(t))).length,
  };
}

/** Con menos clientes, un ejemplo de la clase deja reconocer a alguien. */
export const BRIEF_MIN_CLIENTS = 3;

/** Tacha de un texto las palabras de 4+ letras de cada nombre, con o sin tildes. */
export function sinNombres(nombres: string[]): (t: string) => string {
  const words = [...new Set(nombres.flatMap((n) => n.split(/\s+/)).filter((w) => w.length >= 4))]
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    // Sin tildes en el nombre de la cuenta, con tildes en el resumen (o al revés): tacha ambos.
    .map((w) => fold(w).replace(/[aeioun]/g, (c) => ({ a: '[aá]', e: '[eé]', i: '[ií]', o: '[oó]', u: '[uúü]', n: '[nñ]' })[c] ?? c))
    .filter(Boolean);
  return (t) => (words.length ? t.replace(new RegExp(`(?<![\\p{L}])(${words.join('|')})(?![\\p{L}])`, 'giu'), 'el cliente') : t);
}

/** Los temas que puede ver la clase: los que comparten tres personas o más, contando personas y no sesiones. */
export function temasDeLaClase(sesiones: { user_id: string; key_topics?: string[] | null }[]): { topic: SessionTopic; personas: number }[] {
  return SESSION_TOPICS
    .map((topic) => ({ topic, personas: new Set(sesiones.filter((r) => r.key_topics?.includes(topic)).map((r) => r.user_id)).size }))
    .filter((t) => t.personas >= BRIEF_MIN_CLIENTS)
    .sort((a, b) => b.personas - a.personas);
}

/** Prompt de la clase del lunes. Recibe SOLO conteos: ningún resumen, nombre ni caso sale de aquí. */
export function buildClassBriefPrompt(temas: { topic: string; personas: number }[]): string {
  return [
    'Prepara el BRIEF de la clase grupal de mentalidad del lunes para el mentor que la dicta.',
    'Base: cuántas personas trajeron cada tema a su mentoría (abajo). No hay más datos. Reglas inviolables:',
    '- Habla de PATRONES que aparecen en varias personas. Nunca cuentes el caso de una persona.',
    '- Los ejemplos son inventados a partir del tema, y lo dices así.',
    '- Español, concreto, sin relleno. Sin saludo ni despedida. Texto plano: sin asteriscos ni markdown.',
    'Formato exacto:',
    'TEMA DE LA SEMANA: (una frase)',
    'POR QUÉ ESTE TEMA: (2 frases con los conteos)',
    'TRES IDEAS PARA ENSEÑAR: (lista)',
    'DOS EJEMPLOS INVENTADOS: (lista)',
    'PREGUNTA PARA ABRIR LA CLASE: (una)',
    'EJERCICIO PARA LA SEMANA: (uno, accionable)',
    '',
    `PERSONAS POR TEMA: ${temas.map((t) => `${t.topic} ${t.personas}`).join('; ')}`,
  ].join('\n');
}

// ─── Tablero Semana: una fila por cliente ────────────────────────────────────
export interface ClientBoardRow {
  id: string;
  name: string;
  /** Resúmenes del periodo (sesiones y chat). */
  count: number;
  topics: string[];
  lastAt: string | null;
  /** Inicio del resumen más reciente: «en qué anda». */
  snippet: string;
  overdue: number;
}

/**
 * Cuenta del equipo o de prueba: no es un cliente y no debe mover el tablero.
 * ponytail: se reconoce por rol, dominio del correo y nombre; si aparecen más
 * cuentas de prueba con correo personal, pasar a una marca en profiles.
 */
const INTERNAL_DOMAINS = /@(polarisgrowthinstitute\.com|apple\.com|test\.com|pruebas\.com|polaris\.dev|polaris\.com|claude\.com|web-library\.net)$/i;
const INTERNAL_NAMES = /(^|[^a-záéíóúñ])(qa|test|testapple|prueba|pruebas|apple review|operador)([^a-záéíóúñ]|$)|qa\b/i;
export function isInternalAccount(u: { name?: string | null; email?: string | null; is_admin?: boolean; is_mentor?: boolean; is_closer?: boolean }): boolean {
  return !!u.is_admin || !!u.is_mentor || !!u.is_closer || INTERNAL_DOMAINS.test(u.email ?? '') || INTERNAL_NAMES.test(u.name ?? '') || !(u.name ?? '').trim();
}

/** Junta por cliente lo del periodo. Primero quien tiene vencidas, luego lo más reciente. */
export function clientBoard(
  summaries: { user_id: string; summary?: string | null; key_topics?: string[] | null; created_at: string }[],
  names: Record<string, string>,
  overdue: Record<string, number>,
): ClientBoardRow[] {
  const by = new Map<string, typeof summaries>();
  for (const s of summaries) by.set(s.user_id, [...(by.get(s.user_id) ?? []), s]);
  for (const id of Object.keys(overdue)) if (overdue[id] > 0 && !by.has(id)) by.set(id, []);
  return [...by].map(([id, list]) => {
    const sorted = [...list].sort((a, b) => b.created_at.localeCompare(a.created_at));
    return {
      id,
      name: names[id] ?? (id.startsWith('plaud:') ? id.slice(6) : 'Sin nombre'),
      count: list.length,
      topics: countSessionTopics(list).slice(0, 3).map((t) => t.topic),
      lastAt: sorted[0]?.created_at ?? null,
      snippet: (sorted.find((s) => s.summary)?.summary ?? '').replace(/[#*>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 260),
      overdue: overdue[id] ?? 0,
    };
  }).sort((a, b) => b.overdue - a.overdue || (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));
}

/** Objeciones de las llamadas de venta: patrones con conteo, sin nombres. */
export function buildObjectionsPrompt(calls: { summary: string }[]): string {
  return [
    'Lee estos resúmenes de llamadas de venta de un programa de mentoría y saca las OBJECIONES.',
    'Reglas: agrupa por patrón, de la más repetida a la menos. Sin nombres ni empresas.',
    'Texto plano, sin asteriscos ni markdown. Máximo 6 objeciones. Formato por objeción:',
    'OBJECIÓN (en N de las llamadas): una frase.',
    'Qué hay detrás: una frase.',
    'Cómo se respondió y si funcionó: una frase.',
    'Al final: DOLORES QUE MÁS SE REPITEN: lista corta.',
    '',
    // ponytail: el proxy de IA corta en 64 KB con el prompt de sistema incluido; 30.000 caracteres
    // repartidos entre las llamadas. Si hay muchas, resumir cada una antes en vez de recortar.
    ...calls.slice(0, 15).map((c, i) => `LLAMADA ${i + 1}: ${c.summary.slice(0, Math.floor(30000 / Math.min(calls.length, 15)))}`),
  ].join('\n');
}

// ─── Sesión repartida para el mentor ─────────────────────────────────────────
export interface SessionDigest {
  summary: string;
  /** Lo que se habló. */
  talked: string[];
  /** Qué puede mejorar. */
  improve: string[];
  commitments: string[];
}

/** Parser de la sesión repartida (`summarizeMentorNotes`). Sin marcadores, el
 * texto entero queda como resumen y nada se inventa en las listas. */
export function parseSessionDigest(aiOutput: string): SessionDigest {
  const text = clean(aiOutput);
  if (!text) return { summary: '', talked: [], improve: [], commitments: [] };
  if (!/===\s*[A-ZÁÉÍÓÚÑ]+\s*===/i.test(text)) {
    return { summary: text.slice(0, 1500), talked: [], improve: [], commitments: [] };
  }
  return {
    summary:     extractSection(text, 'RESUMEN').slice(0, 1500),
    talked:      splitList(extractSection(text, 'TEMAS')),
    improve:     splitList(extractSection(text, 'MEJORAR')),
    commitments: splitList(extractSection(text, 'COMPROMISOS')),
  };
}

// ─── 2. parseSummaryBlocks — parser tolerante de la salida de Norman ─────────────
/**
 * Norman devuelve secciones etiquetadas con marcadores `===CLAVE===`:
 *   ===RESUMEN=== / ===TEMAS=== / ===COMPROMISOS=== / ===PREGUNTAS=== / ===TONO=== / ===FOCO===
 * Las listas son líneas `- item`. Si no hay marcadores, todo el texto = resumen.
 */
export function parseSummaryBlocks(aiOutput: string): ParsedSummary {
  const text = clean(aiOutput);
  const empty: ParsedSummary = {
    summary: '',
    key_topics: [],
    commitments: [],
    unresolved_questions: [],
    emotional_tone: '',
    suggested_next_focus: '',
  };
  if (!text) return empty;

  // Sin marcadores → degradar: todo es resumen.
  if (!/===\s*[A-ZÁÉÍÓÚÑ]+\s*===/i.test(text)) {
    return { ...empty, summary: text.slice(0, 4000) };
  }

  // ponytail: los temas fijos van al frente de key_topics (jsonb existente) en vez
  // de una columna nueva — cero migración. Columna propia si hay que consultarlos por SQL.
  const fixed: string[] = matchSessionTopics(splitList(extractSection(text, 'CATEGORIAS')));
  const free = splitList(extractSection(text, 'TEMAS')).filter((t) => !fixed.includes(t));

  return {
    summary:              extractSection(text, 'RESUMEN').slice(0, 4000),
    key_topics:           [...fixed, ...free],
    commitments:          splitList(extractSection(text, 'COMPROMISOS')),
    unresolved_questions: splitList(extractSection(text, 'PREGUNTAS')),
    emotional_tone:       extractSection(text, 'TONO').split('\n')[0]?.trim() ?? '',
    suggested_next_focus: extractSection(text, 'FOCO').trim(),
  };
}

// ─── 3. clientSafeProfile — versión de apoyo para el cliente ─────────────────────
/**
 * Quita campos clínicos/ásperos o privados. El cliente ve su narrativa de progreso,
 * NO los riesgos crudos, patrones emocionales, estilo de decisión, ni contexto de
 * relaciones/salud (privacidad). Las notas privadas del admin viven en otra tabla.
 */
export function clientSafeProfile(profile: MemoryProfile | null | undefined): MemoryProfile {
  const p = profile ?? {};
  return {
    identity_summary:      p.identity_summary ?? null,
    current_goal:          p.current_goal ?? null,
    transformation_goal:   p.transformation_goal ?? null,
    recent_wins:           p.recent_wins ?? [],
    commitments_open:      p.commitments_open ?? [],
    commitments_completed: p.commitments_completed ?? [],
    mentorship_focus:      p.mentorship_focus ?? null,
  };
}

// ─── El umbral — la historia de origen del camino del héroe ──────────────────────
export interface HeroOrigin {
  painPoint: string | null;
  purpose: string | null;
  identity: string | null;
}

/**
 * "Desde dónde → hacia dónde", con las palabras del propio usuario. Devuelve
 * '' si no hay nada que sembrar (onboarding con todo vacío) — el llamador IO
 * no escribe si el resultado es vacío.
 */
export function transformationGoalFromOrigin(origin: HeroOrigin): string {
  const { painPoint, purpose } = origin;
  if (painPoint && purpose) return `Desde: ${painPoint} → Hacia: ${purpose}`;
  if (purpose) return purpose;
  if (painPoint) return `Salir de: ${painPoint}`;
  return '';
}

/**
 * La primera entrada de la línea de tiempo del usuario — "Día 0, el umbral".
 * En sus palabras, no en jerga de sistema, para que el día 60 pueda releer
 * desde dónde partió.
 */
export function heroOriginSummary(origin: HeroOrigin): string {
  const { painPoint, purpose, identity } = origin;
  const parts: string[] = ['Día 0 — el umbral.'];
  if (painPoint) parts.push(`Lo que se interpone hoy: "${painPoint}".`);
  if (purpose)   parts.push(`El norte declarado: "${purpose}".`);
  if (identity)  parts.push(`Quién decide ser: "${identity}".`);
  return parts.join(' ');
}

// ─── 4. assembleMentorMemory — contexto compacto para Norman ─────────────────────
/**
 * Compone lo que `buildSystemPrompt` inyecta en el bloque "MEMORIA DEL CLIENTE".
 * NUNCA incluye briefings ni notas de admin (esos son otra capa). Solo perfil +
 * últimos resúmenes + memorias relevantes ya recuperadas.
 */
export function assembleMentorMemory(
  profile: MemoryProfile | null | undefined,
  summaries: MemorySummaryRow[] | null | undefined,
  memories: MemorySnippet[] | null | undefined,
): AssembledMentorMemory {
  const p = profile ?? {};
  const sums = (summaries ?? []).slice(0, 3);

  const synopsisParts = [
    clean(p.identity_summary),
    p.current_goal ? `Meta actual: ${clean(p.current_goal)}` : '',
    p.decision_style ? `Estilo de decisión: ${clean(p.decision_style)}` : '',
    p.preferred_language_style ? `Prefiere: ${clean(p.preferred_language_style)}` : '',
  ].filter(Boolean);

  const openLoops: string[] = [];
  const seenLoops = new Set<string>();
  for (const s of sums) {
    for (const q of s.unresolved_questions ?? []) {
      const t = clean(q);
      if (t && !seenLoops.has(t.toLowerCase())) {
        seenLoops.add(t.toLowerCase());
        openLoops.push(t);
      }
    }
  }

  const nextFocus =
    clean(sums.find((s) => clean(s.suggested_next_focus))?.suggested_next_focus) ||
    clean(p.mentorship_focus) ||
    null;

  return {
    synopsis: synopsisParts.join(' · '),
    openCommitments: (p.commitments_open ?? []).map((c) => clean(c.text)).filter(Boolean).slice(0, 6),
    recentWins: (p.recent_wins ?? []).map(clean).filter(Boolean).slice(0, 4),
    recurringBlockers: (p.recurring_blockers ?? []).map(clean).filter(Boolean).slice(0, 4),
    openLoops: openLoops.slice(0, 5),
    nextFocus,
    relevantMemories: (memories ?? []).slice(0, 4),
  };
}
