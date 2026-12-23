// ─── Cola de escritura offline (outbox) ──────────────────────────────────────
// Si una escritura del core-loop falla (sin red), la encolamos localmente y la
// reintentamos al abrir la app, al volver a ella, cuando vuelve la conexión y
// cada minuto mientras quede algo pendiente. Así un check-in /
// lección completada hechos offline NO se pierden en el servidor (el estado
// local ya se persiste aparte vía storage/local.ts).
//
// IMPORTANTE: solo encolamos operaciones IDEMPOTENTES (`upsert` con onConflict).
// Reproducir un upsert N veces produce el mismo resultado → replay seguro, sin
// duplicados. Los `insert` no idempotentes (mensajes, sesiones) NO se encolan aquí.

import { AppState } from 'react-native';

import { readLocal, writeLocal } from '@/storage/local';
import { supabase } from '@/lib/supabase';

const QUEUE_KEY = 'offline_queue_v1';
const RETRY_MS = 60_000;

// La cola es genérica (tabla + payload dinámicos), así que usamos una vista sin
// tipar del cliente para el upsert de replay. El cliente tipado rechazaría
// from(string) + Record<string, unknown>.
type UntypedUpsert = {
  from: (table: string) => {
    upsert: (
      values: Record<string, unknown>,
      options?: { onConflict?: string },
    ) => Promise<{ error: { message?: string } | null }>;
    insert: (values: Record<string, unknown>) => Promise<{ error: unknown }>;
  };
};
const untyped = supabase as unknown as UntypedUpsert;

export interface QueuedWrite {
  /** Clave lógica para deduplicar (último valor gana, coherente con upsert). */
  id: string;
  table: string;
  payload: Record<string, unknown>;
  onConflict?: string;
  ts: number;
}

let flushing = false;

/**
 * Encola una escritura idempotente para reintento posterior.
 * Nunca lanza: si el storage falla, no debe romper el flujo del usuario.
 */
export async function enqueueWrite(entry: {
  table: string;
  payload: Record<string, unknown>;
  onConflict?: string;
  id?: string;
}): Promise<void> {
  try {
    const queue = (await readLocal<QueuedWrite[]>(QUEUE_KEY)) ?? [];
    const id = entry.id ?? `${entry.table}:${stableKey(entry.payload, entry.onConflict)}`;
    // Dedup: una sola op pendiente por fila. Se suman las columnas: cambiar el
    // nombre no puede borrar el resto del perfil que aún no había subido.
    const previa = queue.find((q) => q.id === id);
    const deduped = queue.filter((q) => q.id !== id);
    deduped.push({
      id,
      table: entry.table,
      payload: { ...previa?.payload, ...entry.payload },
      onConflict: entry.onConflict,
      ts: Date.now(),
    });
    await writeLocal(QUEUE_KEY, deduped);
  } catch {
    /* noop — el estado local ya quedó persistido por el caller */
  }
}

/** Lo que esta persona guardó en este equipo y aún no ha subido. */
export async function pendientesDe(uid: string): Promise<QueuedWrite[]> {
  const cola = (await readLocal<QueuedWrite[]>(QUEUE_KEY)) ?? [];
  return cola.filter((q) => q.payload.user_id === uid);
}

/**
 * Filas de la base + lo pendiente de esa tabla. Sin esto, reabrir la app con un
 * check-in en la cola lo borraba de la pantalla hasta que lograba subir.
 */
export function conPendientes<T>(filas: T[], cola: QueuedWrite[], tabla: string): T[] {
  const r = [...filas] as Record<string, unknown>[];
  for (const q of cola) {
    if (q.table !== tabla || !q.onConflict) continue;
    const cols = q.onConflict.split(',').map((c) => c.trim());
    const i = r.findIndex((f) => cols.every((c) => f[c] === q.payload[c]));
    if (i >= 0) r[i] = { ...r[i], ...q.payload };
    else r.push({ id: q.id, ...q.payload });
  }
  return r as T[];
}

/**
 * Reintenta todas las escrituras pendientes. Las que sigan fallando se conservan.
 * Reentrante-segura (un solo flush a la vez).
 */
export async function flushQueue(): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    const queue = (await readLocal<QueuedWrite[]>(QUEUE_KEY)) ?? [];
    if (queue.length === 0) return;

    const enviados = new Set<QueuedWrite>();
    for (const item of queue) {
      try {
        const table = untyped.from(item.table);
        const { error } = item.onConflict
          ? await table.upsert(item.payload, { onConflict: item.onConflict })
          : await table.upsert(item.payload);
        if (!error) { enviados.add(item); continue; }
        // 42P10: la BD no tiene árbitro para ese ON CONFLICT (índice ausente o
        // parcial). Reintentar como insert simple — si el insert entra, el dato
        // se salvó; si no, el ítem se conserva para el próximo flush.
        const msg = (error?.message ?? '').toLowerCase();
        if (item.onConflict && (msg.includes('on conflict') || msg.includes('42p10'))) {
          const { error: insErr } = await untyped.from(item.table).insert(item.payload);
          if (!insErr) enviados.add(item);
        }
      } catch {
        /* sigue pendiente; reintentar luego */
      }
    }
    // Se relee la cola: lo que se encoló mientras subíamos no se puede perder.
    const claves = new Set([...enviados].map((i) => `${i.id}|${i.ts}`));
    const actual = (await readLocal<QueuedWrite[]>(QUEUE_KEY)) ?? [];
    await writeLocal(QUEUE_KEY, actual.filter((i) => !claves.has(`${i.id}|${i.ts}`)));
  } finally {
    flushing = false;
  }
}

/**
 * Arranca el flush automático: al inicio, al volver a la app, cuando vuelve la
 * conexión (evento `online` en web/PWA) y cada minuto. Devuelve un limpiador.
 */
export function initOfflineFlush(): () => void {
  const intentar = () => { void flushQueue(); };
  intentar();

  // Nativo no emite `online`, y en web la base puede fallar sin que caiga la red.
  const timer = setInterval(intentar, RETRY_MS);
  const app = AppState.addEventListener('change', (s) => { if (s === 'active') intentar(); });
  const web = typeof window !== 'undefined' && typeof window.addEventListener === 'function';
  if (web) window.addEventListener('online', intentar);

  return () => {
    clearInterval(timer);
    app?.remove?.();
    if (web) window.removeEventListener('online', intentar);
  };
}

// Clave estable a partir del payload + columnas de conflicto (orden determinista).
function stableKey(payload: Record<string, unknown>, onConflict?: string): string {
  if (onConflict) {
    // Usa solo las columnas de conflicto → una entrada por fila lógica.
    const cols = onConflict.split(',').map((c) => c.trim());
    return cols.map((c) => `${c}=${String(payload[c])}`).join('&');
  }
  return JSON.stringify(payload);
}
