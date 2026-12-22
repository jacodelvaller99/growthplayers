/**
 * lib/plaud.ts — cliente de la importación automática de Plaud (IO, admin-only).
 *
 * Todas las funciones degradan a vacío/false con `logSilentError` (patrón de
 * las capas IO): si la tabla o la función no existen todavía, la pantalla de
 * admin muestra estado vacío en vez de romper.
 */
import { supabase } from '@/lib/supabase';
import { logSilentError } from '@/lib/observability';
import type { Borrador } from '@/lib/plaudLogic';

const supa: any = supabase;

export interface PlaudImportRow {
  id: string;
  plaud_file_id: string;
  recording_name: string | null;
  recorded_at: string | null;
  duration_sec: number | null;
  plaud_summary: string | null;
  matched_user_id: string | null;
  status: 'pending_review' | 'processing' | 'ready' | 'imported' | 'ignored' | 'error';
  error: string | null;
  session_id: string | null;
  created_at: string;
  processed_at: string | null;
  /** 'sale' = llamada de venta: no es de un cliente, nunca se asigna. */
  kind: string | null;
  /** Nombre que se oyó en la grabación, para sugerir de quién es. */
  client_label: string | null;
  /** Quién dio la sesión (Google Meet). En Plaud no se sabe: null. */
  mentor_id: string | null;
  /** Lo que propone la IA; vive aquí hasta que el mentor lo aprueba. */
  draft: Borrador | null;
}

export interface PlaudSyncResult {
  ok: boolean;
  fetched?: number;
  ready?: number;
  session_id?: string;
  queued?: number;
  error?: string;
}

/** Dispara el batch a demanda (botón "Sincronizar ahora" en admin). */
export async function triggerPlaudSync(): Promise<PlaudSyncResult> {
  try {
    const { data, error } = await supabase.functions.invoke('plaud-sync', {
      body: { action: 'sync' },
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true, ...data };
  } catch (e) {
    logSilentError('plaud.triggerSync', e);
    return { ok: false, error: e instanceof Error ? e.message : 'Error de conexión' };
  }
}

/** Cola de revisión + últimos imports (RLS admin-only hace el gate). */
export async function fetchPlaudImports(limit = 40): Promise<PlaudImportRow[]> {
  try {
    const { data, error } = await supa
      .from('plaud_imports')
      .select(
        'id, plaud_file_id, recording_name, recorded_at, duration_sec, plaud_summary, matched_user_id, status, error, session_id, created_at, processed_at, kind, client_label, mentor_id, draft',
      )
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []) as PlaudImportRow[];
  } catch (e) {
    logSilentError('plaud.fetchImports', e);
    return [];
  }
}

/** Dice de quién es: la IA deja el borrador listo para aprobar. */
export async function assignPlaudImport(importId: string, userId: string): Promise<PlaudSyncResult> {
  try {
    const { data, error } = await supabase.functions.invoke('plaud-sync', {
      body: { action: 'assign', import_id: importId, user_id: userId },
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true, ...data };
  } catch (e) {
    logSilentError('plaud.assign', e);
    return { ok: false, error: e instanceof Error ? e.message : 'Error de conexión' };
  }
}

/** El mentor aprueba: recién aquí la ficha llega al cliente y a Norman. */
export async function approvePlaudImport(
  importId: string, cambios: { summary: string; commitments: string[]; cumplidos: number[] },
): Promise<PlaudSyncResult> {
  try {
    const { data, error } = await supabase.functions.invoke('plaud-sync', {
      body: { action: 'approve', import_id: importId, ...cambios },
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true, ...data };
  } catch (e) {
    logSilentError('plaud.approve', e);
    return { ok: false, error: e instanceof Error ? e.message : 'Error de conexión' };
  }
}

/** El enlace personal con el que la cuenta de Google de un mentor manda sus sesiones. */
export async function fetchMeetLink(mentorId: string): Promise<{ token: string; last_seen_at: string | null } | null> {
  const { data, error } = await supa.rpc('meet_link', { p_mentor: mentorId });
  if (error) logSilentError('plaud.fetchMeetLink', error);
  return data?.[0] ?? null;
}

/** Descarta un import (no era una sesión de cliente). */
export async function ignorePlaudImport(importId: string): Promise<PlaudSyncResult> {
  try {
    const { data, error } = await supabase.functions.invoke('plaud-sync', {
      body: { action: 'ignore', import_id: importId },
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true, ...data };
  } catch (e) {
    logSilentError('plaud.ignore', e);
    return { ok: false, error: e instanceof Error ? e.message : 'Error de conexión' };
  }
}

/** Sesiones de clientes que esperan dueño (sin las llamadas de venta). */
export const porUbicar = (rows: PlaudImportRow[]): PlaudImportRow[] =>
  rows.filter((r) => (r.status === 'pending_review' || r.status === 'error') && r.kind !== 'sale');

/** La transcripción completa de una sesión grabada. Solo admin (RLS); si no, null. */
export async function fetchTranscriptOfSession(sessionId: string): Promise<string | null> {
  try {
    const [plaud, app] = await Promise.all([
      supa.from('plaud_imports').select('transcript').eq('session_id', sessionId).limit(1).maybeSingle(),
      supa.from('mentorship_sessions').select('transcript').eq('id', sessionId).maybeSingle(),
    ]);
    return plaud.data?.transcript ?? app.data?.transcript ?? null;
  } catch (e) {
    logSilentError('plaud.fetchTranscriptOfSession', e);
    return null;
  }
}

/** Fichas que ya escribió la IA y esperan el sí del mentor. */
export const porAprobarFicha = (rows: PlaudImportRow[]): PlaudImportRow[] => rows.filter((r) => r.status === 'ready' && r.kind !== 'sale');
