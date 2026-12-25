/**
 * CMI LifeFlow — Admin Actions
 *
 * All mutations use the authenticated admin supabase client (anon key + RLS).
 * Admin RLS policies are enforced server-side via profiles.is_admin = true.
 *
 * `supa` is cast to `any` to bypass Supabase's generated types for
 * admin tables that don't yet exist in the schema snapshot.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
import { supabase, intel } from '@/lib/supabase';
import { logSilentError } from '@/lib/observability';
import { deskClientId } from '@/lib/mentorDeskLogic';
import { localDateKey } from '@/lib/utils';
import type { AccessCodeType, CourseId, MembershipProduct } from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const supa: any = supabase;

// ─── Audit helper ─────────────────────────────────────────────────────────────
export async function auditLog(
  adminId: string,
  action: string,
  targetType: string,
  targetId: string,
  metadata: Record<string, unknown> = {},
) {
  try {
    await supa.from('admin_audit_log').insert({
      admin_id:    adminId,
      action,
      target_type: targetType,
      target_id:   targetId,
      metadata,
    }).throwOnError();
  } catch (e) { logSilentError('admin.audit', e); }
}

// ─── Tier sync helper ─────────────────────────────────────────────────────────
// Updates subscription_tier on BOTH profiles (auth-linked) and user_profiles (app data).
// Normalizes product names (e.g. 'lifeflow_premium') to tier names ('premium')
// so the app's subscriptionTier checks work correctly.
const PRODUCT_TO_TIER: Record<string, string> = {
  lifeflow_free:         'free',
  lifeflow_premium:      'premium',
  lifeflow_premium_plus: 'premium_plus',
  polaris:               'premium_plus',
  growthplayers:         'premium_plus',
};

async function syncTier(
  userId: string,
  tier: string,
  expiresAt?: string | null,
): Promise<{ ok: boolean; errors: string[] }> {
  // Normalize product names to canonical tier values expected by the app
  const normalizedTier = PRODUCT_TO_TIER[tier] ?? tier;

  // El tier vive en dos tablas (profiles + user_profiles). Un UPDATE directo con
  // el cliente anon a OTRO usuario matchea 0 filas (RLS self-only) y el trigger
  // anti-escalada bloquea subscription_tier desde 'authenticated' → el mirror
  // fallaba en silencio (membresía activa, perfil en 'free'). Vía RPC SECURITY
  // DEFINER admin_sync_tier: verifica al admin llamante y espeja a AMBAS tablas.
  const { error } = await supa.rpc('admin_sync_tier', {
    target_user: userId,
    new_tier: normalizedTier,
    set_expires: expiresAt !== undefined,
    new_expires_at: expiresAt ?? null,
  });

  const errors: string[] = [];
  if (error) errors.push(`admin_sync_tier: ${error.message}`);

  if (errors.length > 0) {
    console.warn(`[admin] syncTier falló para ${userId}:`, errors.join(' · '));
  }
  return { ok: errors.length === 0, errors };
}

// ─── Trigger ML recalculation (fire & forget) ────────────────────────────────
function triggerML(userId: string) {
  supabase.functions
    .invoke('calculate-intelligence', { body: { user_id: userId } })
    .catch(() => {});
}

// ─── ACTIVATE / UPGRADE MEMBERSHIP ───────────────────────────────────────────
export async function activateMembership(params: {
  adminId: string;
  userId: string;
  product: MembershipProduct | string;
  expiresAt?: string | null;
  pricePaid?: number;
  currency?: string;
  notes?: string;
  activatedBy?: string;
}): Promise<{ success: boolean; membershipId?: string; error?: string }> {
  const {
    adminId, userId, product,
    expiresAt = null,
    pricePaid = 0,
    currency = 'USD',
    notes = '',
    activatedBy = 'admin',
  } = params;

  try {
    // 1. Supersede previous active membership of the same product
    await supa
      .from('user_memberships')
      .update({ status: 'superseded' })
      .eq('user_id', userId)
      .eq('product', product)
      .eq('status', 'active')
      .throwOnError();

    // 2. Insert new membership
    const { data: membership, error: membershipError } = await supa
      .from('user_memberships')
      .insert({
        user_id:      userId,
        product,
        status:       'active',
        activated_by: activatedBy,
        activated_at: new Date().toISOString(),
        expires_at:   expiresAt ?? null,
        price_paid:   pricePaid,
        currency,
        notes:        notes || null,
        created_by:   adminId,
      })
      .select('id')
      .single();

    if (membershipError) throw new Error(membershipError.message);

    // 3. Sync tier to profiles tables
    const tier = await syncTier(userId, product, expiresAt);
    if (!tier.ok) throw new Error('La membresía se anotó, pero el acceso no se abrió. Inténtalo de nuevo.');

    // 4. Audit
    await auditLog(adminId, 'activate_membership', 'user', userId, {
      product, price_paid: pricePaid, expires_at: expiresAt, notes,
    });

    // 5. ML recalculation (background)
    triggerML(userId);

    return { success: true, membershipId: (membership as { id: string }).id };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error desconocido';
    return { success: false, error: msg };
  }
}

// ─── CANCEL / DOWNGRADE ───────────────────────────────────────────────────────
export async function cancelMembership(params: {
  membershipId: string;
  userId: string;
  downgradeTo?: string;
  adminId: string;
  reason?: string;
}): Promise<{ success: boolean; error?: string }> {
  const { membershipId, userId, downgradeTo = 'free', adminId, reason = '' } = params;

  try {
    await supa
      .from('user_memberships')
      .update({ status: 'cancelled', notes: reason || null })
      .eq('id', membershipId)
      .throwOnError();

    await syncTier(userId, downgradeTo, null);

    await auditLog(adminId, 'cancel_membership', 'user', userId, {
      membership_id: membershipId, downgraded_to: downgradeTo, reason,
    });

    triggerML(userId);
    return { success: true };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error desconocido';
    return { success: false, error: msg };
  }
}

// ─── CHANGE TIER DIRECTLY (upgrade / downgrade) ───────────────────────────────
export async function changeTier(params: {
  userId: string;
  newTier: string;
  adminId: string;
  reason?: string;
}): Promise<{ success: boolean; membershipId?: string; error?: string }> {
  return activateMembership({
    adminId:      params.adminId,
    userId:       params.userId,
    product:      params.newTier,
    notes:        params.reason ?? '',
    activatedBy:  'admin_direct',
    pricePaid:    0,
  });
}

// ─── CREATE USER PROFILE (el admin provisiona un usuario auth real) ───────────
// Crear un auth user necesita service-role → va por la edge function `create-user`
// (que verifica is_admin del caller). El tier inicial reusa activateMembership.
/** ¿El error de invoke significa que la edge function NO está desplegada? */
function isFunctionUndeployed(err: unknown): boolean {
  const e = err as { name?: string; message?: string; status?: number } | null;
  const msg = (e?.message ?? String(err ?? '')).toLowerCase();
  return (
    e?.name === 'FunctionsFetchError' ||
    e?.status === 404 ||
    msg.includes('failed to fetch') ||
    msg.includes('not found') ||
    msg.includes('404') ||
    msg.includes('functionsfetcherror')
  );
}

/**
 * Fallback client-side: crea el usuario auth vía `signUp` en un cliente AISLADO
 * (`persistSession: false` + storageKey propio) para NO tocar la sesión del admin.
 * Se usa cuando la edge function `create-user` aún no está desplegada.
 * Diferencia con la edge function: no puede auto-confirmar el email (eso requiere
 * service-role) → si el proyecto exige confirmación, el usuario recibe un correo.
 */
async function createUserViaSignUp(params: {
  email: string; name: string; password: string;
}): Promise<{ userId?: string; needsConfirm: boolean; error?: string }> {
  const url  = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
  const anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
  if (!url || !anon) return { needsConfirm: false, error: 'Configuración de Supabase ausente.' };

  const { createClient } = await import('@supabase/supabase-js');
  const tmp = createClient(url, anon, {
    auth: {
      persistSession: false,        // NO escribe en storage → sesión del admin intacta
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'sb-admin-create-temp',
    },
  });

  const { data, error } = await tmp.auth.signUp({
    email: params.email,
    password: params.password,
    options: { data: { name: params.name } },   // → user_metadata, leído por handle_new_user
  });
  if (error) return { needsConfirm: false, error: error.message };
  const userId = data.user?.id;
  if (!userId) return { needsConfirm: false, error: 'No se pudo crear el usuario.' };

  // Refuerza el name en user_profiles (el trigger lo crea desde el metadata; esto
  // cubre entornos donde el trigger no copia el name). Best-effort.
  try { await supa.from('user_profiles').update({ name: params.name }).eq('user_id', userId); }
  catch { /* el trigger ya lo puso, o RLS no deja — no es crítico */ }

  // Sin `session` inmediata = el proyecto exige confirmación de email.
  return { userId, needsConfirm: !data.session };
}

/** 12 caracteres al azar, sin los que se confunden al dictarlos (0/O, 1/l/I).
 * null si el equipo no tiene azar seguro (app nativa): ahí la escribe quien crea. */
export function claveTemporal(): string | null {
  if (typeof globalThis.crypto?.getRandomValues !== 'function') return null;
  const abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(12)), (b) => abc[b % abc.length]).join('');
}

export async function createUserProfile(params: {
  adminId: string;
  email: string;
  name: string;
  password: string;
  tier?: string;            // tier de suscripción inicial; '' o 'free' = ninguno
}): Promise<{ success: boolean; userId?: string; error?: string; needsConfirm?: boolean; viaFallback?: boolean }> {
  const { adminId, name, password, tier } = params;
  const email = params.email.trim().toLowerCase();

  let userId: string | undefined;
  let viaFallback = false;
  let needsConfirm = false;

  // ── 1. Primario: edge function `create-user` (service-role, usuario ya confirmado) ──
  try {
    const { data, error } = await supabase.functions.invoke('create-user', {
      body: { email, name, password },
    });
    if (error) {
      // Si la función NO está desplegada → caemos al fallback. Otro error real
      // (email duplicado, password corto) se propaga tal cual.
      // El mensaje real viene en el cuerpo de la respuesta; error.message es
      // siempre el genérico «Edge Function returned a non-2xx status code».
      if (!isFunctionUndeployed(error)) {
        const ctx = (error as { context?: Response }).context;
        const body = ctx ? await ctx.json().catch(() => null) : null;
        return { success: false, error: body?.error ?? error.message };
      }
    } else {
      const res = data as { userId?: string; ok?: boolean; error?: string } | null;
      if (res?.userId) userId = res.userId;
      else if (res?.error) return { success: false, error: res.error };
    }
  } catch (err: unknown) {
    if (!isFunctionUndeployed(err)) {
      return { success: false, error: err instanceof Error ? err.message : 'Error desconocido' };
    }
  }

  // ── 2. Fallback: signUp aislado si la edge function no respondió ──
  if (!userId) {
    const fb = await createUserViaSignUp({ email, name, password });
    if (fb.error) return { success: false, error: fb.error };
    userId = fb.userId;
    needsConfirm = fb.needsConfirm;
    viaFallback = true;
  }

  if (!userId) return { success: false, error: 'No se pudo crear el usuario.' };

  // ── 3. Tier de suscripción inicial opcional (reusa el flujo de membresía) ──
  if (tier && tier !== 'free') {
    try { await activateMembership({ adminId, userId, product: tier, activatedBy: 'admin_create' }); }
    catch { /* el usuario quedó creado; el tier se puede fijar luego en Membresías */ }
  }

  await auditLog(adminId, 'create_user', 'user', userId, { email, name, tier: tier ?? null, viaFallback });
  return { success: true, userId, needsConfirm, viaFallback };
}

// ─── EDIT USER PROFILE FIELDS (nombre + etiqueta/badge mostrada como "rol") ────
// El tier de suscripción se cambia con changeTier/activateMembership (ya existente).
export async function updateUserProfile(params: {
  adminId: string;
  userId: string;
  name?: string;
  label?: string;           // user_profiles.tier — el badge que el admin ve como "rol"
}): Promise<{ success: boolean; error?: string }> {
  const { adminId, userId, name, label } = params;
  const newName = typeof name === 'string' ? name.trim() : null;
  const newTier = typeof label === 'string' ? label.trim() : null;
  if (!newName && !newTier) return { success: true };
  try {
    // Vía RPC SECURITY DEFINER (admin_update_user_profile): un UPDATE directo con
    // el cliente anon matchea 0 filas para OTRO usuario (RLS self-only) y no da
    // error → guardado silencioso. La RPC verifica al admin llamante en servidor.
    const { error } = await supa.rpc('admin_update_user_profile', {
      target_user: userId,
      new_name: newName,
      new_tier: newTier,
    });
    if (error) return { success: false, error: error.message };
    await auditLog(adminId, 'update_user_profile', 'user', userId, { name: newName, tier: newTier });
    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error desconocido';
    return { success: false, error: msg };
  }
}

// ─── PONER CONTRASEÑA NUEVA A UN CLIENTE ────────────────────────────────────
// Las contraseñas no se pueden ver (Supabase guarda solo el hash); el admin sí
// puede reemplazarla. Edge function `admin-set-password` (service-role, is_admin).
export async function setUserPassword(params: {
  adminId: string;
  userId: string;
  password: string;
}): Promise<{ success: boolean; error?: string }> {
  const { adminId, userId, password } = params;
  try {
    const { data, error } = await supabase.functions.invoke('admin-set-password', { body: { userId, password } });
    if (error) {
      const ctx = (error as { context?: Response }).context;
      const msg = ctx ? (await ctx.json().catch(() => null))?.error : null;
      return { success: false, error: msg ?? error.message };
    }
    if ((data as { error?: string })?.error) return { success: false, error: (data as { error: string }).error };
    // La contraseña NUNCA va a la auditoría.
    await auditLog(adminId, 'set_password', 'user', userId, {});
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Error desconocido' };
  }
}

/** La contraseña que puso el equipo, mientras el cliente no haya puesto la suya. */
export async function getTeamPassword(userId: string): Promise<{ password: string | null; setAt: string | null }> {
  try {
    const { data, error } = await supabase.functions.invoke('admin-set-password', { body: { action: 'get', userId } });
    if (error) return { password: null, setAt: null };
    return data as { password: string | null; setAt: string | null };
  } catch {
    return { password: null, setAt: null };
  }
}

// ─── ENVIAR ENLACE DE RECUPERACIÓN DE CONTRASEÑA ─────────────────────────────
// Para el caso real: el cliente escribe por WhatsApp diciendo que no puede
// entrar. Antes no había nada que hacer desde el panel salvo crearle otra
// cuenta. Usa el mismo endpoint público que la pantalla de login (no requiere
// service-role): Supabase manda el correo con la plantilla del proyecto.
export async function sendPasswordRecovery(params: {
  adminId: string;
  userId: string;
  email: string;
}): Promise<{ success: boolean; error?: string }> {
  const { adminId, userId } = params;
  const email = params.email.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return { success: false, error: 'Este cliente no tiene un email registrado. Escríbelo para enviarle el enlace.' };
  }
  try {
    const redirectTo =
      typeof window !== 'undefined' ? `${window.location.origin}/reset-password` : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(
      email,
      redirectTo ? { redirectTo } : undefined,
    );
    if (error) {
      const { describeRecoveryError } = await import('@/lib/authRecovery');
      return { success: false, error: describeRecoveryError(error).message };
    }
    // El email NO se registra en la auditoría: es dato personal y el user_id ya
    // identifica al destinatario sin duplicar PII en una tabla de logs.
    await auditLog(adminId, 'send_password_recovery', 'user', userId, {});
    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error desconocido';
    return { success: false, error: msg };
  }
}

// ─── ELIMINAR PERFIL ─────────────────────────────────────────────────────────
// Reusa la edge function `delete-account` (borrado GDPR completo) en modo admin:
// el servidor exige SuperAdmin y rechaza borrar a alguien del equipo.
export async function deleteUserProfile(params: {
  adminId: string;
  userId: string;
}): Promise<{ success: boolean; error?: string }> {
  const { adminId, userId } = params;
  // Antes del borrado: después ya no existe el usuario al que apunta el log.
  await auditLog(adminId, 'delete_user', 'user', userId, {});
  const { data, error } = await supabase.functions.invoke('delete-account', {
    body: { target_user_id: userId },
  });
  const serverMsg = (data as { error?: string } | null)?.error;
  if (error || serverMsg) {
    let msg = serverMsg ?? error?.message ?? 'Error desconocido';
    // FunctionsHttpError trae el cuerpo en context (403 con el motivo).
    try { msg = (await (error as any)?.context?.json?.())?.error ?? msg; } catch { /* sin cuerpo */ }
    return { success: false, error: msg };
  }
  return { success: true };
}

// ─── SET USER ROLE (panel de 4 niveles: superadmin/admin/premium/inicial) ─────
// Vía la RPC SECURITY DEFINER admin_set_user_role, que verifica los privilegios
// del LLAMANTE en el servidor (solo SuperAdmin asigna admin/superadmin). El cambio
// de privilegio no puede hacerse con un UPDATE directo (el trigger anti-escalada
// lo bloquea desde el cliente) — la RPC corre como rol dueño y el trigger la permite.
export type AppRole = 'superadmin' | 'admin' | 'mentor' | 'premium' | 'inicial';

export const APP_ROLE_LABEL: Record<AppRole, string> = {
  superadmin: 'SuperAdmin',
  admin:      'Admin',
  mentor:     'Mentor',
  premium:    'Cliente Premium',
  inicial:    'Cliente Inicial',
};

export async function setUserRole(params: {
  adminId: string;
  userId: string;
  role: AppRole;
}): Promise<{ success: boolean; error?: string }> {
  const { adminId, userId, role } = params;
  try {
    const { error } = await supa.rpc('admin_set_user_role', {
      target_user: userId,
      new_role: role,
    });
    if (error) return { success: false, error: error.message };
    await auditLog(adminId, 'set_user_role', 'user', userId, { role });
    triggerML(userId);
    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error desconocido';
    return { success: false, error: msg };
  }
}

// ─── EXTEND MEMBERSHIP ────────────────────────────────────────────────────────
export async function extendMembership(params: {
  membershipId: string;
  userId: string;
  newExpiresAt: string;
  adminId: string;
}): Promise<{ success: boolean; error?: string }> {
  const { membershipId, userId, newExpiresAt, adminId } = params;

  try {
    const { error } = await supa
      .from('user_memberships')
      .update({ expires_at: newExpiresAt })
      .eq('id', membershipId)
      .eq('user_id', userId);

    if (error) throw new Error(error.message);

    // Sync expiry date to profiles — vía RPC SECURITY DEFINER (el UPDATE directo
    // anon a otro usuario fallaba en silencio, ver admin_sync_tier). new_tier NULL
    // = solo actualizar la expiración, sin tocar el tier.
    await supa.rpc('admin_sync_tier', {
      target_user: userId,
      new_tier: null,
      set_expires: true,
      new_expires_at: newExpiresAt,
    });

    await auditLog(adminId, 'extend_membership', 'user', userId, {
      membership_id: membershipId, new_expires_at: newExpiresAt,
    });

    return { success: true };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error desconocido';
    return { success: false, error: msg };
  }
}

// ─── DEACTIVATE (legacy alias) ────────────────────────────────────────────────
export async function deactivateMembership(params: {
  adminId: string;
  membershipId: string;
  userId: string;
}): Promise<{ success: boolean; error?: string }> {
  return cancelMembership({
    membershipId: params.membershipId,
    userId:       params.userId,
    adminId:      params.adminId,
    downgradeTo:  'free',
  });
}

// ─── Course Access ────────────────────────────────────────────────────────────

export async function grantCourseAccess(params: {
  adminId: string;
  userId: string;
  courseId: CourseId;
  moduleIds?: string[] | null;
  expiresAt?: string | null;
  notes?: string;
}): Promise<{ success: boolean; accessId?: string; error?: string }> {
  const { data, error } = await supa
    .from('user_course_access')
    .insert({
      user_id:    params.userId,
      course_id:  params.courseId,
      module_ids: params.moduleIds ?? null,
      granted_by: params.adminId,
      expires_at: params.expiresAt ?? null,
      is_active:  true,
      notes:      params.notes ?? null,
    })
    .select('id')
    .single();

  if (error) return { success: false, error: error.message };

  const accessId = (data as { id: string }).id;
  await auditLog(params.adminId, 'grant_course_access', 'course', accessId, {
    user_id: params.userId, course_id: params.courseId,
  });
  return { success: true, accessId };
}

export async function revokeCourseAccess(params: {
  adminId: string;
  accessId: string;
  userId: string;
}): Promise<{ success: boolean; error?: string }> {
  const { error } = await supa
    .from('user_course_access')
    .update({ is_active: false })
    .eq('id', params.accessId);

  if (error) return { success: false, error: error.message };

  await auditLog(params.adminId, 'revoke_course_access', 'course', params.accessId, {
    user_id: params.userId,
  });
  return { success: true };
}

// ─── Access Codes ─────────────────────────────────────────────────────────────

function generateCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
    if (i === 3) code += '-';
  }
  return code;
}

export async function createAccessCode(params: {
  adminId: string;
  type: AccessCodeType;
  maxUses?: number;
  expiresAt?: string | null;
  notes?: string;
  label?: string;
  customCode?: string;
}): Promise<{ success: boolean; code?: string; codeId?: string; error?: string }> {
  const code = params.customCode ? params.customCode.toUpperCase() : generateCode();

  try {
    // Direct INSERT — no RPC needed for code creation
    const { data, error } = await supa
      .from('access_codes')
      .insert({
        code,
        type:       params.type,
        max_uses:   params.maxUses ?? 1,
        uses_count: 0,
        is_active:  true,
        expires_at: params.expiresAt ?? null,
        notes:      params.notes ?? null,
        label:      params.label ?? null,
        created_by: params.adminId,
      })
      .select('id')
      .single();

    if (error) return { success: false, error: error.message };
    const codeId = (data as { id: string }).id;

    await auditLog(params.adminId, 'create_access_code', 'access_code', codeId, {
      code, type: params.type, max_uses: params.maxUses ?? 1,
    });

    return { success: true, code, codeId };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error desconocido';
    return { success: false, error: msg };
  }
}

export async function deactivateAccessCode(params: {
  adminId: string;
  codeId: string;
  code: string;
}): Promise<{ success: boolean; error?: string }> {
  const { error } = await supa
    .from('access_codes')
    .update({ is_active: false })
    .eq('id', params.codeId);

  if (error) return { success: false, error: error.message };

  await auditLog(params.adminId, 'deactivate_access_code', 'access_code', params.codeId, {
    code: params.code,
  });
  return { success: true };
}

// ─── Redeem Access Code ───────────────────────────────────────────────────────

export async function redeemAccessCode(params: {
  code: string;
  userId: string;
}): Promise<{
  status: 'ok' | 'invalid' | 'exhausted' | 'expired' | 'inactive';
  product?: MembershipProduct;
  error?: string;
}> {
  try {
    // Camino bueno: una RPC que valida, consume Y activa la membresía en una
    // sola transacción del lado del servidor (migración 20260804010000).
    //
    // El camino de abajo —SELECT de cliente sobre `access_codes`— lleva roto
    // desde el endurecimiento de seguridad P0: esa tabla dejó de tener política
    // de SELECT para no-admin, así que el SELECT devuelve cero filas y esta
    // función respondía 'invalid' a códigos perfectamente válidos. Se conserva
    // solo como degradación pre-migración; en cuanto la RPC exista, no corre.
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: rpcStatus, error: rpcErr } = await (supa as any)
        .rpc('redeem_access_code_for_user', { p_code: params.code.trim().toUpperCase() });
      if (!rpcErr && typeof rpcStatus === 'string') {
        if (rpcStatus !== 'ok') {
          return { status: rpcStatus as 'invalid' | 'exhausted' | 'expired' | 'inactive' };
        }
        // La membresía ya está creada y el tier sincronizado por la RPC. Se
        // vuelve a leer el producto solo para el copy de confirmación.
        const { data: mem } = await supa
          .from('user_memberships')
          .select('product')
          .eq('user_id', params.userId)
          .order('activated_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        return { status: 'ok', product: (mem as { product?: MembershipProduct } | null)?.product };
      }
    } catch (_) { /* RPC ausente (pre-migración) → camino de abajo */ }

    // 1. Fetch code record
    const { data: codeData, error: fetchError } = await supa
      .from('access_codes')
      .select('id, type, is_active, max_uses, uses_count, expires_at')
      .eq('code', params.code.trim().toUpperCase())
      .single();

    if (fetchError || !codeData) return { status: 'invalid' };

    const row = codeData as {
      id: string; type: AccessCodeType; is_active: boolean;
      max_uses: number; uses_count: number; expires_at: string | null;
    };

    // 2. Validate state
    if (!row.is_active)                           return { status: 'inactive' };
    if (row.expires_at && new Date(row.expires_at) < new Date()) return { status: 'expired' };
    if (row.uses_count >= row.max_uses)            return { status: 'exhausted' };

    // 3. Atomic increment — optimistic concurrency: only update if count unchanged
    // Note: use .select('id') without head:true — head:true on PATCH returns null count
    const { data: updatedRows, error: updateError } = await supa
      .from('access_codes')
      .update({ uses_count: row.uses_count + 1 })
      .eq('id', row.id)
      .eq('uses_count', row.uses_count)   // guard: prevent double-spend
      .select('id');

    if (updateError || !updatedRows || updatedRows.length === 0) return { status: 'exhausted' };

    // 4. Map code type → membership product
    const { CODE_TYPE_PRODUCT } = await import('./types');
    const product = CODE_TYPE_PRODUCT[row.type] ?? 'lifeflow_free';

    // 5. Record usage
    if (params.userId) {
      try {
        await supa.from('access_code_uses').insert({
          code_id: row.id,
          user_id: params.userId,
        });
      } catch (_) { /* access_code_uses not yet migrated — safe to skip */ }

      // 6. Activate membership
      try {
        await supa.from('user_memberships').insert({
          user_id:      params.userId,
          product,
          status:       'active',
          activated_by: 'access_code',
          activated_at: new Date().toISOString(),
        });
        // Sync tier to profiles tables
        await syncTier(params.userId, product, null);
      } catch (_) { /* user_memberships not yet migrated */ }
    }

    return { status: 'ok', product };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error desconocido';
    return { status: 'invalid', error: msg };
  }
}

// ─── Send message as Norman ───────────────────────────────────────────────────

export async function sendMessageAsNorman(params: {
  adminId: string;
  userId: string;
  message: string;
}): Promise<{ success: boolean; error?: string }> {
  const { error } = await intel.conversations().insert({
    user_id:    params.userId,
    role:       'assistant',
    content:    params.message,
    created_at: new Date().toISOString(),
  });

  if (error) return { success: false, error: error.message };

  await auditLog(params.adminId, 'send_message_as_norman', 'user', params.userId, {
    preview: params.message.substring(0, 100),
  });
  return { success: true };
}

// ─── Mentoría por el cliente (el mentor opera; el usuario usa lo mínimo) ──────
// Requiere la migración 20260710000000_admin_mentorship_write.sql (WITH CHECK
// admin en ms_own/mt_own); sin ella el INSERT/UPDATE matchea 0 filas por RLS.

export async function adminAddMentorshipNote(params: {
  adminId: string;
  userId: string;
  week: number;
  text: string;
}): Promise<{ success: boolean; error?: string }> {
  const text = params.text.trim();
  if (!text) return { success: false, error: 'Nota vacía' };
  const { error } = await supa.from('mentorship_sessions').insert({
    user_id:      params.userId,
    week:         params.week,
    session_date: localDateKey(new Date()),
    notes:        text,
    action_plan:  [],
  });
  if (error) return { success: false, error: error.message };
  await auditLog(params.adminId, 'mentorship_note_added', 'user', params.userId, {
    week: params.week,
    preview: text.substring(0, 100),
  });
  return { success: true };
}

export async function adminUpdateActionPlan(params: {
  adminId: string;
  userId: string;
  sessionId: string;
  actionPlan: { text: string; week?: number | null; source?: string; done?: boolean }[];
}): Promise<{ success: boolean; error?: string }> {
  const { error, count } = await supa
    .from('mentorship_sessions')
    .update({ action_plan: params.actionPlan }, { count: 'exact' })
    .eq('id', params.sessionId)
    .eq('user_id', params.userId);
  if (error) return { success: false, error: error.message };
  if (count === 0) return { success: false, error: 'RLS bloqueó el update (¿migración admin_mentorship_write aplicada?)' };
  await auditLog(params.adminId, 'mentorship_plan_updated', 'user', params.userId, {
    session_id: params.sessionId,
    items: params.actionPlan.length,
  });
  return { success: true };
}

export async function adminToggleMentorshipTask(params: {
  adminId: string;
  userId: string;
  taskId: string;
  completed: boolean;
}): Promise<{ success: boolean; error?: string }> {
  const { error, count } = await supa
    .from('mentorship_tasks')
    .update(
      { completed: params.completed, completed_at: params.completed ? new Date().toISOString() : null },
      { count: 'exact' },
    )
    .eq('id', params.taskId)
    .eq('user_id', params.userId);
  if (error) return { success: false, error: error.message };
  if (count === 0) return { success: false, error: 'RLS bloqueó el update (¿migración admin_mentorship_write aplicada?)' };
  await auditLog(params.adminId, 'mentorship_task_toggled', 'user', params.userId, {
    task_id: params.taskId,
    completed: params.completed,
  });
  return { success: true };
}

export async function adminDeleteMentorshipSession(params: {
  adminId: string;
  userId: string;
  sessionId: string;
}): Promise<{ success: boolean; error?: string }> {
  const { error } = await supa
    .from('mentorship_sessions')
    .delete()
    .eq('id', params.sessionId)
    .eq('user_id', params.userId);
  if (error) return { success: false, error: error.message };
  await auditLog(params.adminId, 'mentorship_session_deleted', 'user', params.userId, {
    session_id: params.sessionId,
  });
  return { success: true };
}

// ─── Mentor Assignments (Focus Desk) ───────────────────────────────────────────

export async function assignMentor(params: {
  adminId: string;
  userId: string;
  mentorId: string | null; // null = quitar asignación
}): Promise<{ success: boolean; error?: string }> {
  const { adminId, userId, mentorId } = params;
  if (mentorId === null) {
    const { error } = await supa.from('mentor_assignments').delete().eq('user_id', userId);
    if (error) return { success: false, error: error.message };
  } else {
    const { data, error } = await supa
      .from('mentor_assignments')
      .upsert(
        { user_id: userId, mentor_id: mentorId, assigned_by: adminId, assigned_at: new Date().toISOString() },
        { onConflict: 'user_id' },
      )
      .select('user_id');
    if (error) return { success: false, error: error.message };
    if (!data || data.length === 0) {
      return { success: false, error: 'RLS bloqueó la asignación (¿migración mentor_assignments aplicada?)' };
    }
  }
  await auditLog(adminId, 'assign_mentor', 'user', userId, { mentor_id: mentorId });
  return { success: true };
}

// ─── Autosave de notas de sesión (Espacio del Mentor) ──────────────────────────
// Una fila por (cliente, semana): client_id = deskClientId(week) hace el upsert
// idempotente — cada autosave pisa la misma fila. NUNCA incluye action_plan en
// el payload: el upsert solo toca columnas provistas, así el plan (que se edita
// por adminUpdateActionPlan) no se pisa entre sí.
const lastNoteAudit = new Map<string, number>(); // `${userId}:${week}` → epoch ms
const NOTE_AUDIT_THROTTLE_MS = 5 * 60 * 1000; // ponytail: sin esto, una sesión de escritura mete ~50 filas de audit

export async function adminUpsertSessionNote(params: {
  adminId: string;
  userId: string;
  week: number;
  text: string;
}): Promise<{ success: boolean; sessionId?: string; error?: string }> {
  const { adminId, userId, week, text } = params;
  const { data, error } = await supa
    .from('mentorship_sessions')
    .upsert(
      {
        user_id: userId,
        client_id: deskClientId(week),
        week,
        session_date: localDateKey(new Date()),
        notes: text,
      },
      { onConflict: 'user_id,client_id' },
    )
    .select('id')
    .maybeSingle();
  if (error) return { success: false, error: error.message };
  if (!data) {
    return { success: false, error: 'RLS bloqueó el upsert (¿migraciones de mentorship_sessions client_id aplicadas?)' };
  }
  const throttleKey = `${userId}:${week}`;
  const now = Date.now();
  if (now - (lastNoteAudit.get(throttleKey) ?? 0) > NOTE_AUDIT_THROTTLE_MS) {
    lastNoteAudit.set(throttleKey, now);
    await auditLog(adminId, 'mentorship_note_autosaved', 'user', userId, {
      week,
      preview: text.substring(0, 100),
    });
  }
  return { success: true, sessionId: (data as { id: string }).id };
}

// ─── ML Recalculation ─────────────────────────────────────────────────────────

export async function recalculateUserMLAction(params: {
  adminId: string;
  userId: string;
}): Promise<{ success: boolean; error?: string }> {
  const { error } = await supabase.functions.invoke('calculate-intelligence', {
    body: { user_id: params.userId },
  });
  if (error) return { success: false, error: error.message };
  await auditLog(params.adminId, 'recalculate_ml', 'user', params.userId, {});
  return { success: true };
}

export async function recalculateAllMLAction(adminId: string): Promise<{ success: boolean; error?: string }> {
  const { error } = await supabase.functions.invoke('calculate-intelligence', {
    body: { batch: 'all' },
  });
  if (error) return { success: false, error: error.message };
  await auditLog(adminId, 'recalculate_all_ml', 'user', 'all', {});
  return { success: true };
}

/**
 * Dispara sync-wearables para TODAS las conexiones activas (todos los
 * usuarios). El edge function ahora acepta batch:'all' de un admin
 * autenticado además de service_role (antes solo aceptaba service_role,
 * así que un botón admin invocándolo con el JWT normal siempre daba 401).
 */
export async function syncAllWearablesAction(adminId: string): Promise<{ success: boolean; processed?: number; error?: string }> {
  const { data, error } = await supabase.functions.invoke('sync-wearables', {
    body: { batch: 'all' },
  });
  if (error) return { success: false, error: error.message };
  await auditLog(adminId, 'sync_all_wearables', 'user', 'all', { processed: data?.processed });
  return { success: true, processed: data?.processed };
}
