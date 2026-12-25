/** Puertas, lado del equipo. Solo el panel completo: lo impone la base, que además anota cada cambio. */
import type { Cambio, Motivo } from '@/lib/puertasLogic';
import { supabase } from '@/lib/supabase';

const db: any = supabase;

export interface PuertaAdmin { id: string; nombre: string; abierta: boolean; programas: string[]; pide_entrada: boolean }
export interface Pedido { id: string; door_id: string; user_id: string; respuestas: { pregunta: string; respuesta: string }[]; created_at: string }
export interface Excepcion { door_id: string; user_id: string; abierta: boolean }

export async function fetchPuertas(): Promise<{ puertas: PuertaAdmin[]; pedidos: Pedido[]; personas: Excepcion[]; programas: { id: string; nombre: string }[] }> {
  const [a, b, c, d] = await Promise.all([
    db.from('access_doors').select('id, nombre, abierta, programas, pide_entrada').order('orden').throwOnError(),
    db.from('access_door_requests').select('id, door_id, user_id, respuestas, created_at').eq('estado', 'pendiente').order('created_at').throwOnError(),
    db.from('access_door_people').select('door_id, user_id, abierta').throwOnError(),
    db.from('sales_programs').select('id, nombre').eq('activo', true).order('precio').throwOnError(),
  ]);
  return { puertas: a.data ?? [], pedidos: b.data ?? [], personas: c.data ?? [], programas: d.data ?? [] };
}

export async function cambiarPuerta(id: string, parte: Partial<Pick<PuertaAdmin, 'abierta' | 'programas'>>): Promise<void> {
  const { data } = await db.from('access_doors').update(parte).eq('id', id).select('id').throwOnError();
  if (!data?.length) throw new Error('la base no lo aceptó');
}
export async function decidirEntrada(id: string, aprobar: boolean): Promise<void> {
  await db.rpc('decidir_entrada', { p_id: id, p_aprobar: aprobar }).throwOnError();
}

export async function puertasDe(persona: string): Promise<{ id: string; nombre: string; motivo: Motivo }[]> {
  const { data } = await db.rpc('puertas_de', { p_persona: persona }).throwOnError();
  return data ?? [];
}
/** null = sin excepción: vuelve a la regla general. */
export async function ponerExcepcion(puerta: string, persona: string, abierta: boolean | null): Promise<void> {
  if (abierta === null) await db.from('access_door_people').delete().eq('door_id', puerta).eq('user_id', persona).throwOnError();
  else await db.from('access_door_people').upsert({ door_id: puerta, user_id: persona, abierta }, { onConflict: 'door_id,user_id' }).throwOnError();
}

export type CambioDeAcceso = Cambio & { id: string; admin_id: string | null; created_at: string };
export async function cambiosDe(persona: string): Promise<CambioDeAcceso[]> {
  const { data } = await db.from('admin_audit_log').select('id, admin_id, action, metadata, created_at').eq('target_id', persona)
    .like('action', 'acceso_%').order('created_at', { ascending: false }).limit(20).throwOnError();
  return data ?? [];
}
