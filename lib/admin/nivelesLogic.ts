/**
 * Niveles de Polaris y permisos del equipo — cuentas puras.
 *
 * Son dos decisiones distintas: el NIVEL es lo que la persona compró; el PERMISO,
 * lo que puede abrir del panel. Los niveles son los programas activos de
 * `sales_programs` (los mismos de los contratos): cambian allá, no aquí.
 *
 * El nombre del nivel se guarda en `user_memberships.notes` con `activated_by = 'nivel'`.
 * ponytail: sin columna nueva. Si un programa cambia de nombre, sus clientes conservan el anterior;
 * para evitarlo haría falta una columna `program_id`.
 */
import type { UserMembership } from './types';
import { esFecha, type Programa, type Ventas } from './ventasLogic';

export const POR_NIVEL = 'nivel';

export interface Nivel {
  id: string;
  nombre: string;
  incluye: string[];
  /** Meses de LifeFlow según el contrato. null = de por vida; undefined = el contrato no lo dice. */
  meses: number | null | undefined;
  /** Lo que abre en la app. */
  tier: 'premium' | 'premium_plus';
}

export function mesesDe(entregables: string[]): number | null | undefined {
  const linea = entregables.find((e) => /life\s*flow/i.test(e));
  if (!linea) return undefined;
  if (/vitalicio/i.test(linea)) return null;
  const m = /\((\d+)\)\s*(mes|año)/i.exec(linea);
  return m ? Number(m[1]) * (m[2].toLowerCase() === 'año' ? 12 : 1) : undefined;
}

/** Del más pequeño al más grande. El primero abre «premium»; los demás, el seguimiento profundo. */
export function nivelesDe(programas: Programa[]): Nivel[] {
  return programas.filter((p) => p.activo)
    .sort((a, b) => (a.precio ?? 0) - (b.precio ?? 0))
    .map((p, i) => ({
      id: p.id, nombre: p.nombre, incluye: p.entregables.map((e) => e.replace(/\*\*/g, '')),
      meses: mesesDe(p.entregables), tier: i === 0 ? 'premium' : 'premium_plus',
    }));
}

export function cuantoDura(meses: number | null | undefined): string {
  if (meses === undefined) return 'Tú pones hasta cuándo';
  if (meses === null) return 'De por vida';
  if (meses % 12 === 0) return meses === 12 ? '1 año' : `${meses / 12} años`;
  return meses === 1 ? '1 mes' : `${meses} meses`;
}

const vigente = (m: UserMembership, ahora: number) => !m.expires_at || new Date(m.expires_at).getTime() > ahora;
const esGratis = (m: UserMembership) => /free$/.test(String(m.product));

export interface Actual {
  /** null = tiene acceso de antes, sin un nivel anotado. */
  nivel: string | null;
  vence: string | null;
  vencido: boolean;
  fila: UserMembership;
}

/** Lo que tiene hoy. Un nivel anotado manda sobre un acceso de antes; lo vigente, sobre lo vencido. */
export function actualDe(ms: UserMembership[], ahora = Date.now()): Actual | null {
  const [fila] = ms.filter((m) => m.status === 'active' && !esGratis(m)).sort((a, b) =>
    Number(vigente(b, ahora)) - Number(vigente(a, ahora))
    || Number(b.activated_by === POR_NIVEL) - Number(a.activated_by === POR_NIVEL)
    || Number(!b.expires_at) - Number(!a.expires_at)
    || (b.expires_at ?? b.activated_at).localeCompare(a.expires_at ?? a.activated_at));
  if (!fila) return null;
  return {
    nivel: fila.activated_by === POR_NIVEL ? fila.notes?.trim() || null : null,
    vence: fila.expires_at ?? null, vencido: !vigente(fila, ahora), fila,
  };
}

/** Suma meses sin saltarse de mes: 31 de enero + 1 = 28 de febrero. */
export function sumarMeses(fecha: string, meses: number): string {
  const [a, m, d] = fecha.split('-').map(Number);
  const fin = new Date(Date.UTC(a, m - 1 + meses + 1, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1 + meses, Math.min(d, fin))).toISOString().slice(0, 10);
}

/** Hasta cuándo, propuesto. Renovar el mismo nivel suma a lo que le queda. '' = que lo escriba quien lo da. */
export function hastaPropuesta(n: Nivel, actual: Actual | null, hoy: string, dia: (iso: string) => string): string {
  if (!n.meses) return '';
  const sigue = actual?.nivel === n.nombre && !actual.vencido && actual.vence;
  return sumarMeses(sigue ? dia(sigue) : hoy, n.meses);
}

export function faltaEnFecha(fecha: string, sinFin: boolean, hoy: string): string {
  if (sinFin) return '';
  if (!esFecha(fecha.trim())) return 'Escribe la fecha así: 2027-04-30.';
  return fecha.trim() < hoy ? 'Esa fecha ya pasó.' : '';
}

/** Lo que compró: el contrato manda; sin contrato, el programa de la venta. La venta más reciente gana. */
export function compradoPor(v: Pick<Ventas, 'llamadas' | 'contratos' | 'programas'>, userId: string): string | null {
  const ventas = v.llamadas.filter((l) => l.user_id === userId && l.resultado === 'cerro')
    .sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''));
  for (const l of ventas) {
    const p = v.contratos.find((c) => c.call_id === l.id)?.programa ?? v.programas.find((x) => x.id === l.programa_id)?.nombre;
    if (p) return p;
  }
  return null;
}

export interface Persona { id: string; nombre: string; actual: Actual | null; comprado: string | null }

export function personasDe(
  gente: { id: string; name: string }[], ms: UserMembership[], v: Pick<Ventas, 'llamadas' | 'contratos' | 'programas'>, ahora = Date.now(),
): Persona[] {
  return gente.map((u) => ({
    id: u.id, nombre: u.name, comprado: compradoPor(v, u.id), actual: actualDe(ms.filter((m) => m.user_id === u.id), ahora),
  })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

/** Compró un nivel que existe y no lo tiene puesto (o ya se le venció). */
export const leFalta = (p: Persona, niveles: Nivel[]) =>
  !!p.comprado && niveles.some((n) => n.nombre === p.comprado) && (p.actual?.nivel !== p.comprado || p.actual.vencido);

export interface Ciclo { sinContrato: number; sinCuenta: number; sinNivel: number; sinMentor: number }

/** Dónde se está quedando la gente, de la venta a la mentoría. */
export function cicloDe(v: Pick<Ventas, 'llamadas' | 'contratos'>, personas: Persona[], conMentor: Set<string>, niveles: Nivel[]): Ciclo {
  const cerradas = v.llamadas.filter((l) => l.resultado === 'cerro');
  const contrato = new Set(v.contratos.map((c) => c.call_id));
  return {
    sinContrato: cerradas.filter((l) => !contrato.has(l.id)).length,
    sinCuenta: cerradas.filter((l) => contrato.has(l.id) && !l.user_id).length,
    sinNivel: personas.filter((p) => leFalta(p, niveles)).length,
    sinMentor: personas.filter((p) => p.actual && !p.actual.vencido && !conMentor.has(p.id)).length,
  };
}

// ─── Permisos ────────────────────────────────────────────────────────────────
export type Permiso = 'cliente' | 'mentor' | 'admin' | 'superadmin';
export const PERMISOS: { id: Permiso; titulo: string; detalle: string }[] = [
  { id: 'cliente', titulo: 'Cliente', detalle: 'Usa la app. No ve el panel del equipo.' },
  { id: 'mentor', titulo: 'Mentor', detalle: 'Ve y atiende solo a los clientes que le asignes.' },
  { id: 'admin', titulo: 'Administrador', detalle: 'Ve a todos los clientes.' },
  { id: 'superadmin', titulo: 'SuperAdmin', detalle: 'Además nombra y quita administradores.' },
];

/** Vender no reemplaza el permiso, se suma: un mentor también puede ser closer. Vive en `sales_closers`. */
export const CLOSER = { titulo: 'Closer', detalle: 'Usa la app. En el panel, solo sus llamadas, sus ventas y sus contratos.' };

export interface Marcas {
  is_admin?: boolean | null; is_superadmin?: boolean | null; is_mentor?: boolean | null; full_admin_panel?: boolean | null;
  /** Con acceso a Ventas hoy (`sales_closers.activo`). */
  closer?: boolean;
}
export const permisoDe = (p: Marcas): Permiso =>
  (p.is_superadmin ? 'superadmin' : p.is_admin ? 'admin' : p.is_mentor ? 'mentor' : 'cliente');

export function comoSeLlama(m: Marcas): string {
  const p = permisoDe(m);
  if (m.closer && p === 'cliente') return CLOSER.titulo;
  return `${PERMISOS.find((x) => x.id === p)!.titulo}${m.closer ? ' y closer' : ''}`;
}

/** Tocar a un administrador, o nombrarlo, es solo de un SuperAdmin. La base impone lo mismo. */
export const puedeCambiar = (soySuper: boolean, de: Permiso, a: Permiso) =>
  soySuper || !([de, a] as string[]).some((x) => x === 'admin' || x === 'superadmin');
