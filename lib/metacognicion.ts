/**
 * Cómo piensas — leer y guardar. Vive en journal_entries con
 * `entry_type: 'freeform'` (nadie más lo usa) y la pregunta en `title`.
 */
import type { Entrada } from '@/lib/metacognicionLogic';
import { conPendientes, enqueueWrite, flushQueue, pendientesDe } from '@/lib/offlineQueue';
import { logSilentError } from '@/lib/observability';
import { bio } from '@/lib/supabase';
import { readLocal, writeLocal } from '@/storage/local';

const TIPO = 'freeform';

/** Las más recientes primero, con lo que aún no ha subido. `completo: false` = la base no respondió y solo va lo de este equipo. */
export async function leerEntradas(userId: string): Promise<{ entradas: Entrada[]; completo: boolean }> {
  const [{ data, error }, cola] = await Promise.all([
    bio.reflections()
      .select('id,title,content,created_at,energy_tag,linked_metric_date')
      .eq('user_id', userId).eq('entry_type', TIPO)
      .order('created_at', { ascending: false }).limit(60),
    pendientesDe(userId),
  ]);
  if (error) logSilentError('metacognicion.leer', error);
  const mias = cola.filter((q) => q.payload.entry_type === TIPO);
  const entradas = (conPendientes(data ?? [], mias, 'journal_entries') as Entrada[])
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return { entradas, completo: !error };
}

/**
 * Siempre por la cola: queda en el equipo antes de tocar la red, y la apuesta se
 * suma a la misma fila en vez de competir con una copia vieja. Lanza solo si no
 * se pudo guardar ni en el equipo ni en la base.
 */
export async function guardarEntrada(userId: string, e: Entrada): Promise<void> {
  const payload = { ...e, user_id: userId, entry_type: TIPO };
  await enqueueWrite({ table: 'journal_entries', payload, onConflict: 'id' });
  if ((await pendientesDe(userId)).some((q) => q.payload.id === e.id)) { void flushQueue(); return; }
  const { error } = await bio.reflections().upsert(payload, { onConflict: 'id' });
  if (error) throw error;
}

// ─── En este equipo: si ya respondió hoy y si quiere el aviso ────────────────
const ULTIMA = 'pregunta:ultima';
const AVISO = 'avisos:pregunta';
export interface Aviso { on: boolean; hora: number }

/** El último día que respondió, según este equipo. */
export async function ultimaRespondida(userId: string): Promise<string | null> {
  const u = await readLocal<{ userId: string; dia: string }>(ULTIMA);
  return u?.userId === userId ? u.dia : null;
}
/** Nunca retrocede: responder tarde la de ayer no borra que hoy ya respondió. */
export async function marcarRespondida(userId: string, dia: string): Promise<void> {
  const u = await ultimaRespondida(userId);
  if (!u || dia > u) await writeLocal(ULTIMA, { userId, dia });
}
/** Encendido por defecto; solo suena si la persona dio permiso en su teléfono. */
export const leerAviso = async (): Promise<Aviso> => (await readLocal<Aviso>(AVISO)) ?? { on: true, hora: 20 };
export const guardarAviso = (a: Aviso) => writeLocal(AVISO, a);

// ─── Llevarlo a Norman ───────────────────────────────────────────────────────
// En memoria y no en la dirección: lo que alguien escribe de sí no va en una URL.
let paraNorman: string | null = null;
export const llevarANorman = (texto: string) => { paraNorman = texto; };
export const tomarParaNorman = () => { const t = paraNorman; paraNorman = null; return t; };
