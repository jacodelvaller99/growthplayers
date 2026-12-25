/** Puertas y Avalon — leer y escribir lo propio. Todo lanza si falla: «cerrada» y «no se pudo leer» se dicen distinto. */
import type { DiaDeVictorias, Puerta, Victoria } from '@/lib/puertasLogic';
import { supabase } from '@/lib/supabase';

const db: any = supabase; // tablas nuevas: no están en los tipos generados

export async function fetchMisPuertas(): Promise<Puerta[]> {
  const { data } = await db.rpc('mis_puertas').throwOnError();
  return data ?? [];
}

export type Solicitud = 'pendiente' | 'aprobada' | 'rechazada';
export async function miSolicitud(userId: string, puerta: string): Promise<Solicitud | null> {
  const { data } = await db.from('access_door_requests').select('estado').eq('user_id', userId).eq('door_id', puerta)
    .order('created_at', { ascending: false }).limit(1).throwOnError();
  return data?.[0]?.estado ?? null;
}
export async function pedirEntrada(puerta: string, respuestas: { pregunta: string; respuesta: string }[]): Promise<void> {
  await db.from('access_door_requests').insert({ door_id: puerta, respuestas }).throwOnError();
}

export interface Reto { inicio: string; comparte: boolean; dias: DiaDeVictorias[] }
/** Entrar por primera vez empieza el reto. */
export async function fetchReto(userId: string, hoy: string): Promise<Reto> {
  const leer = () => db.from('avalon_miembros').select('inicio, comparte').eq('user_id', userId).throwOnError();
  let { data } = await leer();
  if (!data?.length) {
    await db.from('avalon_miembros').upsert({ user_id: userId, inicio: hoy }, { onConflict: 'user_id', ignoreDuplicates: true }).throwOnError();
    ({ data } = await leer());
  }
  if (!data?.length) throw new Error('sin lectura');
  const { data: dias } = await db.from('avalon_victorias').select('dia, fisica, mental, espiritual').eq('user_id', userId)
    .order('dia', { ascending: false }).limit(60).throwOnError();
  return { ...data[0], dias: dias ?? [] };
}
/** Escribe solo la que se tocó: dos toques seguidos no se pisan. */
export async function marcarVictoria(userId: string, dia: string, cual: Victoria, hecha: boolean): Promise<void> {
  await db.from('avalon_victorias').upsert({ user_id: userId, dia, [cual]: hecha }, { onConflict: 'user_id,dia' }).throwOnError();
}
export async function compartirAvance(userId: string, comparte: boolean): Promise<void> {
  await db.from('avalon_miembros').update({ comparte }).eq('user_id', userId).throwOnError();
}
export async function fetchGrupo(): Promise<{ nombre: string; dias: number }[]> {
  const { data } = await db.rpc('avalon_grupo').throwOnError();
  return data ?? [];
}
/** Su sala y lo próximo. La base solo los entrega a quien puede abrir la puerta. */
export async function fetchSala(puerta: string): Promise<{ id: string; eventos: { id: string; title: string; starts_at: string }[] } | null> {
  const { data } = await db.from('community_spaces').select('id').eq('puerta', puerta).eq('is_archived', false).limit(1).throwOnError();
  if (!data?.length) return null;
  const { data: eventos } = await db.from('community_events').select('id, title, starts_at').eq('space_id', data[0].id).eq('status', 'scheduled')
    .gte('starts_at', new Date().toISOString()).order('starts_at').limit(5).throwOnError();
  return { id: data[0].id, eventos: eventos ?? [] };
}
