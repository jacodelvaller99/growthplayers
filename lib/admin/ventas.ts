/** Tablero de ventas — leer y escribir (tablas sales_*, solo panel completo). Nada de Go High Level. */
import { createUserProfile } from '@/lib/admin/actions';
import { datosDelCierre, type Campana, type Cierre, type Contrato, type Cuota, type Intento, type Llamada, type Programa, type Ventas } from '@/lib/admin/ventasLogic';
import { leerGuia, mensajesParaGuia, type Guia, type LlamadaGrabada } from '@/lib/admin/guiaVentasLogic';
import { streamAnthropic } from '@/lib/anthropic';
import { generateUUID } from '@/lib/analytics';
import { supabase } from '@/lib/supabase';
import { localDateKey } from '@/lib/utils';

// Tablas nuevas, sin tipos generados.
const db: any = supabase;
const PAGINA = 1000;

/** Todas las filas: la base corta en 1000 sin avisar y un total de dinero incompleto no se nota. */
async function todas<T>(tabla: string): Promise<T[]> {
  const filas: T[] = [];
  for (;;) {
    const { data } = await db.from(tabla).select('*').order('id').range(filas.length, filas.length + PAGINA - 1).throwOnError();
    filas.push(...(data ?? []));
    if ((data ?? []).length < PAGINA) return filas;
  }
}

/** De la campaña, un closer solo recibe el nombre: lo que costó no sale de la base. */
async function campanasCloser(): Promise<Campana[]> {
  const { data } = await db.rpc('campanas_closer').throwOnError();
  return (data ?? []).map((c: { id: string; nombre: string }) => ({ ...c, inversion: null, contactos: null }));
}

/** Lanza si algo no carga: «no hay ventas» y «no se pudieron leer» se dicen distinto. A un closer la base le da solo lo suyo. */
export async function fetchVentas(closer = false): Promise<Ventas> {
  const [campanas, llamadas, cuotas, programas, contratos, plantilla] = await Promise.all([
    closer ? campanasCloser() : todas<Campana>('sales_campaigns'), todas<Llamada>('sales_calls'), todas<Cuota>('sales_installments'),
    todas<Programa>('sales_programs'), todas<Contrato>('sales_contracts'), todas<{ texto: string }>('sales_contract_template'),
  ]);
  return {
    campanas: campanas.sort((a, b) => a.nombre.localeCompare(b.nombre)), llamadas, cuotas,
    programas: programas.sort((a, b) => (a.precio ?? 0) - (b.precio ?? 0)), contratos, plantilla: plantilla[0]?.texto ?? null,
  };
}

export async function cerrarLlamada(
  id: string, c: Cierre, extra: { campana: string | null; cliente: string; responsable: string; programa: string | null },
): Promise<void> {
  const d = datosDelCierre(c);
  await db.rpc('cerrar_llamada', {
    p_id: id, p_fecha: localDateKey(new Date()), p_asistio: d.asistio, p_oferta: d.oferta, p_resultado: d.resultado,
    p_motivo: d.motivo, p_vendido: d.vendido, p_pagado: d.pagado, p_seguimiento: d.seguimiento, p_campana: extra.campana,
    p_cliente: extra.cliente.trim() || null, p_vence: d.vence, p_responsable: extra.responsable.trim() || null,
    p_programa: extra.programa, p_cuotas: d.cuotas,
  }).throwOnError();
}

/** `antes`: la llamada tal como estaba, agendada o en seguimiento; null si nació con el cierre (se borra). */
export async function deshacerLlamada(id: string, antes: Llamada | null): Promise<void> {
  await db.rpc('deshacer_llamada', {
    p_id: id, p_agendada: !!antes, p_campana: antes?.campana_id ?? null, p_cliente: antes?.cliente ?? null,
    // Solo si venía de un seguimiento: así funciona igual antes y después de la migración 20261224020000.
    ...(antes?.resultado ? { p_oferta: antes.oferta, p_resultado: antes.resultado, p_seguimiento: antes.seguimiento } : {}),
  }).throwOnError();
}

export async function marcarCobrada(id: string, cobrada: boolean): Promise<void> {
  const { data } = await db.from('sales_installments')
    .update({ pagada_at: cobrada ? new Date().toISOString() : null }).eq('id', id).select('id').throwOnError();
  if (!data?.length) throw new Error('esa cuota ya no existe');
}

/** `antes`: los intentos que se veían en pantalla. Si otra persona anotó uno mientras tanto, falla en vez de pisarlo. */
export async function anotarIntento(id: string, antes: number, x: Intento): Promise<void> {
  const { data } = await db.from('sales_installments').update(x).eq('id', id).eq('intentos', antes).select('id').throwOnError();
  if (!data?.length) throw new Error('esa cuota cambió mientras tanto');
}

/** Reparte en cuotas mensuales lo que falta de una venta. */
export async function armarCuotas(venta: string, vence: string, cuotas: number, responsable: string | null): Promise<void> {
  await db.rpc('armar_cuotas', { p_venta: venta, p_vence: vence, p_cuotas: cuotas, p_responsable: responsable }).throwOnError();
}

/**
 * Une la venta con la cuenta del cliente en la app. Si el correo ya tiene cuenta, usa esa sin tocarla;
 * si no, la crea con acceso premium. No le envía ningún correo.
 */
export async function unirCuenta(p: { venta: string; adminId: string; correo: string; nombre: string }): Promise<string> {
  const email = p.correo.trim().toLowerCase();
  const { data } = await db.from('user_profiles').select('user_id').eq('email', email).limit(1).throwOnError();
  let id: string | undefined = data?.[0]?.user_id;
  if (!id) {
    const r = await createUserProfile({ adminId: p.adminId, email, name: p.nombre, password: generateUUID(), tier: 'premium' });
    if (!r.success || !r.userId) throw new Error(r.error ?? 'no se pudo crear la cuenta');
    id = r.userId;
  }
  const { data: venta } = await db.from('sales_calls').update({ user_id: id }).eq('id', p.venta).select('id').throwOnError();
  if (!venta?.length) throw new Error('esa venta ya no existe');
  return id;
}

export async function guardarContrato(c: Omit<Contrato, 'drive_url'>): Promise<void> {
  // Repetir con el mismo id (se cayó la red) no crea otro ni cambia el texto ya guardado.
  await db.from('sales_contracts').upsert(c, { onConflict: 'id', ignoreDuplicates: true }).throwOnError();
}

export async function marcarFirmado(id: string, firmado: boolean): Promise<void> {
  const { data } = await db.from('sales_contracts').update({ firmado }).eq('id', id).select('id').throwOnError();
  if (!data?.length) throw new Error('ese contrato ya no existe');
}

/** Solo el recién hecho y sin firmar. */
export async function borrarContrato(id: string): Promise<void> {
  const { data } = await db.from('sales_contracts').delete().eq('id', id).eq('firmado', false).select('id').throwOnError();
  if (!data?.length) throw new Error('ese contrato ya no se puede borrar');
}

export interface CloserFila { user_id: string; nombre: string; activo: boolean }

export async function fetchClosers(): Promise<CloserFila[]> {
  const { data } = await db.from('sales_closers').select('user_id, nombre, activo').order('nombre').throwOnError();
  return data ?? [];
}

/** true si la cuenta es nueva. A quien ya tenía cuenta no se le toca la contraseña ni lo demás que usa. */
export async function agregarCloser(p: { adminId: string; nombre: string; correo: string; clave: string }): Promise<boolean> {
  const email = p.correo.trim().toLowerCase(), nombre = p.nombre.trim();
  const { data } = await db.from('user_profiles').select('user_id').eq('email', email).limit(1).throwOnError();
  const ya: string | undefined = data?.[0]?.user_id;
  if (ya) {
    const { data: antes } = await db.from('sales_closers').update({ activo: true, nombre }).eq('user_id', ya).select('user_id').throwOnError();
    if (!antes?.length) await db.from('sales_closers').insert({ user_id: ya, nombre }).throwOnError();
    return false;
  }
  const r = await createUserProfile({ adminId: p.adminId, email, name: nombre, password: p.clave, tier: 'premium' }); // usa toda la app
  if (!r.success || !r.userId) throw new Error(r.error ?? 'no se pudo crear la cuenta');
  await db.from('sales_closers').insert({ user_id: r.userId, nombre, solo_closer: true }).throwOnError();
  return true;
}

export async function activarCloser(id: string, activo: boolean): Promise<void> {
  const { data } = await db.from('sales_closers').update({ activo }).eq('user_id', id).select('user_id').throwOnError();
  if (!data?.length) throw new Error('ese closer ya no existe');
}

/** null = vuelve a ser solo del panel completo. */
export async function asignarCloser(llamada: string, closer: string | null): Promise<void> {
  const { data } = await db.from('sales_calls').update({ closer_id: closer }).eq('id', llamada).select('id').throwOnError();
  if (!data?.length) throw new Error('esa llamada ya no existe');
}

/** La más nueva primero. A un closer la base solo le entrega las aprobadas. */
export async function fetchGuias(): Promise<Guia[]> {
  const { data } = await db.from('sales_guides').select('*').order('created_at', { ascending: false }).limit(20).throwOnError();
  return data ?? [];
}

export async function escribirGuia(llamadas: LlamadaGrabada[]): Promise<void> {
  const secciones = leerGuia(await streamAnthropic(mensajesParaGuia(llamadas), () => {}, undefined, 120_000), llamadas.map((l) => l.nombre));
  if (!secciones) throw new Error('la IA respondió incompleto');
  await db.from('sales_guides').insert({ secciones, llamadas: Math.min(llamadas.length, 15) }).throwOnError();
}

export async function aprobarGuia(id: string, secciones: Record<string, string>): Promise<void> {
  const { data } = await db.from('sales_guides').update({ secciones, estado: 'aprobada', aprobada_at: new Date().toISOString() })
    .eq('id', id).eq('estado', 'borrador').select('id').throwOnError();
  if (!data?.length) throw new Error('esa guía ya se aprobó');
}
