// ─── Pure helpers — extracted for testability ────────────────────────────────

/**
 * EL DÍA ES EL DÍA LOCAL DE LA PERSONA — una sola regla para toda la app.
 *
 * Antes se guardaba la fecha UTC y se comparaba con la local: en Colombia, un
 * check-in después de las 7 p. m. quedaba con fecha de mañana. Hoy lo volvía a
 * pedir y al día siguiente ya aparecía hecho.
 */
export function localDateKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Fecha guardada → 'YYYY-MM-DD'. Conviven dos formatos: el DATE plano de
 * Supabase (ya es un día, no se convierte) y el instante ISO que escribe el
 * cliente (se lleva a la hora local).
 */
export function dayKeyOf(iso: string): string {
  // Estado viejo sin fecha: sin día (NaN aguas abajo), nunca un crash.
  if (!iso) return '';
  if (/^\d{4}-\d{2}-\d{2}($|T00:00:00(\.0+)?Z$)/.test(iso)) return iso.slice(0, 10);
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso.slice(0, 10) : localDateKey(d);
}

/** Número de día corrido: restar dos da días de calendario, sin cambios de horario. */
export const dayNumberOf = (iso: string): number => Date.parse(dayKeyOf(iso)) / 86_400_000;

/** Raw day counter (1-based, uncapped). Used internally and for other calculations. */
export function diffDays(fromIso: string): number {
  return Math.max(1, dayNumberOf(localDateKey(new Date())) - dayNumberOf(fromIso) + 1);
}

/**
 * Protocol day (1–90 hard cap).
 *
 * The Protocolo Soberano is a 90-day program. Once completed, the counter
 * stays at 90 rather than incrementing beyond the program boundary.
 * Use this everywhere protocolDay is displayed to the user.
 */
export function calcProtocolDay(fromIso: string): number {
  return Math.min(diffDays(fromIso), 90);
}

/**
 * Racha real: días calendario CONSECUTIVOS hacia atrás desde `today` con
 * check-in registrado. Un hueco corta — si el último check-in fue anteayer,
 * la racha es 0.
 *
 * POR QUÉ vive aquí: las pantallas mostraban `Math.max(checkIns.length,
 * protocolDay)`, que crece SOLO con el calendario (los check-ins remotos vienen
 * capados a 30 y protocolDay llega a 90, así que desde el día 31 devolvía
 * siempre días de calendario). Alguien que abandonó el día 3 veía "Racha 47"
 * con icono de llama. Este producto confronta al usuario con sus datos; si el
 * dato miente, no hay confrontación posible.
 *
 * CLAVE DE DÍA = `dayKeyOf`: el día local de la persona.
 *
 * `today` es parámetro (default `new Date()`) para poder testear sin fake timers.
 */
export function computeStreak(checkIns: { date: string }[], today: Date = new Date()): number {
  if (!checkIns?.length) return 0;
  const days = new Set(checkIns.map((c) => dayNumberOf(c.date)));
  let streak = 0;
  let cursor = dayNumberOf(localDateKey(today));
  // Termina en el primer día sin check-in; el Set es finito, no hay bucle infinito.
  while (days.has(cursor)) {
    streak++;
    cursor--;
  }
  return streak;
}

// ─── Sovereign Score v2 ───────────────────────────────────────────────────────

export interface SovereignScoreInput {
  energy: number;
  clarity: number;
  stress: number;
  sleep: number;
  streak: number;
  completedLessons: number;
  completedTasks: number;
  wellnessMeditation?: number;   // sessions completed
  wellnessBreathing?: number;
  wellnessBinaural?: number;
}

/**
 * Sovereign Score v2 (0–1000).
 *
 * checkinScore   = avg(energy, clarity, (10-stress), sleep) / 10 × 200  — max 200
 * lessonScore    = min(completedLessons × 15, 400)                       — max 400
 * taskScore      = min(completedTasks × 25, 200)                         — max 200
 * streakBonus    = 150 if streak ≥ 30 | 50 if streak ≥ 7 | 0            — max 150
 * wellnessBonus  = meditation×5 + breathing×3 + binaural×2 (capped 100) — max 100
 * result         = min(round(sum), 1000)
 */
export function calcSovereignScore(opts: SovereignScoreInput): number {
  const checkinScore =
    ((opts.energy + opts.clarity + (10 - opts.stress) + opts.sleep) / 4) * 20;
  const lessonScore    = Math.min(opts.completedLessons * 15, 400);
  const taskScore      = Math.min(opts.completedTasks * 25, 200);
  const streakBonus    = opts.streak >= 30 ? 150 : opts.streak >= 7 ? 50 : 0;
  const wellnessBonus  = Math.min(
    (opts.wellnessMeditation ?? 0) * 5 +
    (opts.wellnessBreathing  ?? 0) * 3 +
    (opts.wellnessBinaural   ?? 0) * 2,
    100,
  );
  return Math.min(Math.round(checkinScore + lessonScore + taskScore + streakBonus + wellnessBonus), 1000);
}

export type SovereignTier = 'ELITE' | 'AVANZADO' | 'EN ASCENSO' | 'INICIANDO';

/**
 * Tier from score: ELITE (≥800) · AVANZADO (≥600) · EN ASCENSO (≥400) · INICIANDO (<400)
 */
export function calcSovereignTier(score: number): SovereignTier {
  if (score >= 800) return 'ELITE';
  if (score >= 600) return 'AVANZADO';
  if (score >= 400) return 'EN ASCENSO';
  return 'INICIANDO';
}

// ─── Sovereign Score "delta-driven" — premia el CAMBIO, no el absoluto ─────────
//
// calcSovereignScore (arriba) premia valores absolutos/frecuencia — el admin
// rankea por él, NO se toca. Estas funciones miden PROGRESO: el cuerpo de hoy
// contra la línea base del propio cliente (sus primeros 7 días). Reusa el patrón
// de coachIntelligenceLogic (semana actual vs previa) + biometricLogic (baseline).
//
// PURO: las ventanas se derivan de las FECHAS de los check-ins (el más reciente
// como referencia) — nunca Date.now()/new Date() sin argumento.

/** Check-in mínimo necesario para el cálculo de progreso. */
export interface SovereignCheckIn {
  date: string;        // ISO
  energy: number;      // 0–10
  clarity: number;     // 0–10
  stress: number;      // 0–10 (se invierte a coherence = 10-stress)
  sleep: number;       // 0–10
}

/** Promedio compuesto de las 4 dimensiones (coherence ya invertida). */
export interface SovereignDimensions {
  energy: number;
  clarity: number;
  coherence: number;   // = 10 - stress
  sleep: number;
}

export interface SovereignBaseline extends SovereignDimensions {
  /** true si alguna ventana de 7 días calendario juntó ≥3 check-ins. */
  ready: boolean;
}

export type SovereignDeltaState = 'gaining' | 'stable' | 'declining';

export interface SovereignDelta {
  hasBaseline: boolean;
  /** Cambio % del compuesto (energy+clarity+coherence+sleep) vs línea base. */
  deltaPct: number;
  /** Cambio en puntos por dimensión (positivo = mejor). */
  subDeltas: SovereignDimensions;
  /** Síntesis legible para la UI. */
  label: string;
  state: SovereignDeltaState;
}

const DAY_MS_SOVEREIGN = 86_400_000;

/** ms del inicio del día de un ISO (para agrupar por día calendario). */
const dayStartMs = (iso: string): number => dayNumberOf(iso) * DAY_MS_SOVEREIGN;

/** Promedio de un campo numérico sobre un set de check-ins (0 si vacío). */
function avgField(rows: SovereignCheckIn[], pick: (c: SovereignCheckIn) => number): number {
  if (!rows.length) return 0;
  return rows.reduce((a, c) => a + pick(c), 0) / rows.length;
}

/** Compuesto = energy + clarity + coherence + sleep (máx 40). */
function compositeOf(d: SovereignDimensions): number {
  return d.energy + d.clarity + d.coherence + d.sleep;
}

/**
 * Línea base soberana. Regla: la PRIMERA ventana de 7 días calendario, que
 * empiece en el día de algún check-in, con ≥3 check-ins — y se promedian esos.
 * Antes la ventana era fija desde el check-in más antiguo: una primera semana
 * floja (<3 lecturas) dejaba al cliente sin línea base para siempre.
 */
export function calcSovereignBaseline(checkIns: SovereignCheckIn[]): SovereignBaseline {
  const empty: SovereignBaseline = { ready: false, energy: 0, clarity: 0, coherence: 0, sleep: 0 };
  if (!checkIns || checkIns.length < 3) return empty;

  const sorted = checkIns
    .map((c) => ({ c, d: dayStartMs(c.date) }))
    .sort((a, b) => a.d - b.d);
  // ponytail: O(n²) en el peor caso; n = check-ins de 90 días, irrelevante.
  let inWindow: SovereignCheckIn[] = [];
  for (let i = 0; i < sorted.length && inWindow.length < 3; i++) {
    const windowEnd = sorted[i].d + 7 * DAY_MS_SOVEREIGN; // [día_i, día_i + 7)
    inWindow = sorted.slice(i).filter((x) => x.d < windowEnd).map((x) => x.c);
  }

  if (inWindow.length < 3) return empty;

  return {
    ready: true,
    energy: avgField(inWindow, (c) => c.energy),
    clarity: avgField(inWindow, (c) => c.clarity),
    coherence: avgField(inWindow, (c) => 10 - c.stress),
    sleep: avgField(inWindow, (c) => c.sleep),
  };
}

/**
 * Delta soberano: promedio de los ÚLTIMOS 7 días calendario (contados hacia atrás
 * desde el check-in más reciente) contra la línea base. Sin línea base lista
 * (días 1–7) → `hasBaseline:false`, la UI muestra "construyendo tu línea base".
 *
 * `deltaPct` = cambio % del compuesto; `state` = gaining (≥+5%) / declining (≤−5%)
 * / stable. `label` cita el driver dominante (mayor |subDelta|).
 */
export function calcSovereignDelta(checkIns: SovereignCheckIn[]): SovereignDelta {
  const flat: SovereignDimensions = { energy: 0, clarity: 0, coherence: 0, sleep: 0 };
  const none: SovereignDelta = {
    hasBaseline: false,
    deltaPct: 0,
    subDeltas: { ...flat },
    label: 'Construyendo tu línea base',
    state: 'stable',
  };

  const baseline = calcSovereignBaseline(checkIns);
  if (!baseline.ready) return none;

  // Ventana actual = últimos 7 días calendario desde el check-in más reciente.
  const newest = Math.max(...checkIns.map((c) => dayStartMs(c.date)));
  const windowStart = newest - 6 * DAY_MS_SOVEREIGN; // inclusivo: 7 días
  const recent = checkIns.filter((c) => dayStartMs(c.date) >= windowStart);

  const current: SovereignDimensions = {
    energy: avgField(recent, (c) => c.energy),
    clarity: avgField(recent, (c) => c.clarity),
    coherence: avgField(recent, (c) => 10 - c.stress),
    sleep: avgField(recent, (c) => c.sleep),
  };

  const subDeltas: SovereignDimensions = {
    energy: current.energy - baseline.energy,
    clarity: current.clarity - baseline.clarity,
    coherence: current.coherence - baseline.coherence,
    sleep: current.sleep - baseline.sleep,
  };

  const baseComposite = compositeOf(baseline);
  const curComposite = compositeOf(current);
  const deltaPct = baseComposite > 0
    ? ((curComposite - baseComposite) / baseComposite) * 100
    : 0;

  const state: SovereignDeltaState =
    deltaPct >= 5 ? 'gaining' : deltaPct <= -5 ? 'declining' : 'stable';

  // Driver dominante = dimensión con mayor cambio absoluto.
  const dims: { key: keyof SovereignDimensions; es: string }[] = [
    { key: 'energy', es: 'energía' },
    { key: 'clarity', es: 'claridad' },
    { key: 'coherence', es: 'coherencia' },
    { key: 'sleep', es: 'sueño' },
  ];
  const dominant = dims.reduce((best, d) =>
    Math.abs(subDeltas[d.key]) > Math.abs(subDeltas[best.key]) ? d : best,
  );
  const dv = subDeltas[dominant.key];
  const head = state === 'gaining' ? 'ascenso' : state === 'declining' ? 'descenso' : 'estable';
  const sign = dv >= 0 ? '+' : '';
  const label = `${head} · ${sign}${dv.toFixed(1)} de ${dominant.es} vs tu línea base`;

  return { hasBaseline: true, deltaPct, subDeltas, label, state };
}
