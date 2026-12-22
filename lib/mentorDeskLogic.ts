/**
 * mentorDeskLogic — lógica pura del Espacio del Mentor (autosave por semana).
 */
import { calcProtocolDay } from '@/lib/utils';
import { currentWeekNumber, TOTAL_WEEKS } from '@/data/mentorship';
import { dedupeActions, isSameAction } from '@/lib/mentorPrepLogic';

/**
 * Identificador estable de la fila "de escritorio" de una semana. Hace el
 * autosave idempotente: mismo (user_id, client_id) → mismo upsert siempre.
 */
export function deskClientId(week: number): string {
  const w = Math.max(1, Math.trunc(week) || 1);
  return `desk:w${w}`;
}

/**
 * Semana activa del Espacio del Mentor: derivada del protocolo si hay fecha
 * de inicio, sin quedar nunca por detrás de la última semana con sesión; si no
 * hay fecha (o es inválida), esa última semana; si tampoco hay eso, 1.
 */
export function deskWeek(
  protocolStartDate: string | null | undefined,
  sessions: { week: number | null }[],
): number {
  const maxWeek = Math.min(sessions.reduce((max, s) => (s.week && s.week > max ? s.week : max), 1), TOTAL_WEEKS);
  const day = protocolStartDate ? calcProtocolDay(protocolStartDate) : NaN;
  return Number.isNaN(day) ? maxWeek : Math.max(currentWeekNumber(day), maxWeek);
}

export interface DeskWeekSplit<T> {
  /** La fila del escritorio de esta semana (client_id estable), o null si aún no se ha escrito. */
  draft: T | null;
  /** Resto de sesiones de la misma semana (notas legacy anteriores al autosave), mismo orden de entrada. */
  previous: T[];
}

/** Separa las sesiones de una semana entre el draft del escritorio y las notas anteriores. */
export function splitWeekSessions<T extends { week: number | null; client_id?: string | null }>(
  sessions: T[],
  week: number,
): DeskWeekSplit<T> {
  const id = deskClientId(week);
  const ofWeek = sessions.filter((s) => s.week === week);
  const draft = ofWeek.find((s) => s.client_id === id) ?? null;
  const previous = ofWeek.filter((s) => s !== draft);
  return { draft, previous };
}

/** Compromisos repartidos por la IA → plan de la semana. Lo que puso el mentor
 * a mano no se toca; lo automático anterior se reemplaza (la IA re-reparte
 * cuando las notas crecen), conservando lo ya marcado como hecho. */
export function mergeAutoPlan<T extends { text: string; source?: string; done?: boolean; week?: number | null }>(
  current: T[],
  commitments: string[],
  week: number | null,
): { text: string; source?: string; done?: boolean; week?: number | null }[] {
  const doneAuto = new Set(current.filter((p) => p.source === 'auto' && p.done).map((p) => p.text.trim().toLowerCase()));
  const kept = current.filter((p) => p.source !== 'auto');
  // Lo que el mentor ya escribió con otras palabras no se repite como "auto".
  const auto = dedupeActions(commitments.map((t) => ({ text: t.trim() })).filter((t) => t.text))
    .filter((t) => !kept.some((p) => isSameAction(p.text, t.text)))
    .map(({ text }) => ({ text, week, source: 'auto', done: doneAuto.has(text.toLowerCase()) }));
  return [...kept, ...auto];
}