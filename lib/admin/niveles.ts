/** Niveles y permisos — leer y escribir. Los permisos de fondo los impone la base (RLS + admin_sync_tier + admin_set_user_role). */
import { auditLog, setUserRole } from '@/lib/admin/actions';
import { actualDe, POR_NIVEL, type Marcas, type Nivel, type Permiso } from '@/lib/admin/nivelesLogic';
import type { UserMembership } from '@/lib/admin/types';
import { supabase } from '@/lib/supabase';

// user_memberships no está en los tipos generados.
const db: any = supabase;

/** Lanza si no carga: «no tiene nivel» y «no se pudo leer» se dicen distinto. */
export async function fetchMembresias(userId?: string): Promise<UserMembership[]> {
  const q = db.from('user_memberships').select('*').eq('status', 'active').limit(1000);
  const { data } = await (userId ? q.eq('user_id', userId) : q).throwOnError();
  return data ?? [];
}

export async function fetchMarcas(userId: string): Promise<Marcas> {
  const { data } = await db.from('profiles').select('is_admin, is_superadmin, is_mentor, full_admin_panel').eq('id', userId).single().throwOnError();
  return data;
}

export async function fetchEquipo(): Promise<(Marcas & { id: string })[]> {
  const { data } = await db.from('profiles').select('id, is_admin, is_superadmin, is_mentor, full_admin_panel')
    .or('is_admin.eq.true,is_mentor.eq.true').throwOnError();
  return data ?? [];
}

const sincronizar = (userId: string, tier: string, hasta: string | null) =>
  db.rpc('admin_sync_tier', { target_user: userId, new_tier: tier, set_expires: true, new_expires_at: hasta }).throwOnError();

/** Primero el acceso (ahí la base dice si puedes); luego el registro, y al final se cierra lo anterior.
 * Si se corta a la mitad, repetirlo lo deja bien. */
async function poner(userId: string, tier: string, fila: Record<string, unknown> & { expires_at: string | null }): Promise<void> {
  await sincronizar(userId, tier, fila.expires_at);
  const { data } = await db.from('user_memberships')
    .insert({ user_id: userId, status: 'active', activated_at: new Date().toISOString(), ...fila }).select('id').single().throwOnError();
  await db.from('user_memberships').update({ status: 'superseded' }).eq('user_id', userId).eq('status', 'active').neq('id', data.id).throwOnError();
}

export async function darNivel(p: { adminId: string; userId: string; nivel: Nivel; hasta: string | null }): Promise<void> {
  await poner(p.userId, p.nivel.tier, {
    product: p.nivel.tier, notes: p.nivel.nombre, activated_by: POR_NIVEL, expires_at: p.hasta, created_by: p.adminId,
  });
  await auditLog(p.adminId, 'dar_nivel', 'user', p.userId, { nivel: p.nivel.nombre, hasta: p.hasta });
}

export async function quitarNivel(p: { adminId: string; userId: string }): Promise<void> {
  await sincronizar(p.userId, 'free', null);
  await db.from('user_memberships').update({ status: 'cancelled' }).eq('user_id', p.userId).eq('status', 'active').throwOnError();
  await auditLog(p.adminId, 'quitar_nivel', 'user', p.userId, {});
}

/** «Ver ventas y dinero». La base solo se lo acepta a un SuperAdmin; si no, lo deja como estaba y aquí se nota. */
export async function ponerPanel(p: { adminId: string; userId: string; completo: boolean }): Promise<void> {
  const { data } = await db.from('profiles').update({ full_admin_panel: p.completo }).eq('id', p.userId).select('full_admin_panel').throwOnError();
  if (data?.[0]?.full_admin_panel !== p.completo) throw new Error('Solo un SuperAdmin puede cambiar esto.');
  await auditLog(p.adminId, 'panel_completo', 'user', p.userId, { completo: p.completo });
}

const TIER: Record<string, string> = { premium: 'premium', lifeflow_premium: 'premium' };

/** Volver a cliente conserva el nivel que tenía: la función de la base lo reinicia, así que se pone de nuevo. */
export async function cambiarPermiso(p: { adminId: string; userId: string; permiso: Permiso; panel: boolean }): Promise<void> {
  const antes = p.permiso === 'cliente' ? actualDe(await fetchMembresias(p.userId)) : null;
  if (p.panel && p.permiso !== 'admin' && p.permiso !== 'superadmin') await ponerPanel({ ...p, completo: false });
  const r = await setUserRole({ adminId: p.adminId, userId: p.userId, role: p.permiso === 'cliente' ? (antes ? 'premium' : 'inicial') : p.permiso });
  if (!r.success) throw new Error(r.error);
  if (!antes) return;
  const { product, notes, activated_by, activated_at, expires_at, price_paid, currency, created_by } = antes.fila;
  await poner(p.userId, TIER[product] ?? 'premium_plus', {
    product, notes, activated_by, activated_at, price_paid, currency, created_by, expires_at: expires_at ?? null,
  }).catch(() => { throw new Error('Ya es cliente, pero su nivel no se guardó. Revísalo en Su nivel.'); });
}