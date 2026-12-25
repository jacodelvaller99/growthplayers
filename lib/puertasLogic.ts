/** Puertas y Avalon — las cuentas, sin pantalla ni base. Quién puede abrir lo decide la base (`puerta_motivo`). */
import { dayNumberOf } from '@/lib/utils';

export interface Puerta { id: string; nombre: string; abierta: boolean; pide_entrada: boolean }

const RUTAS: [RegExp, string][] = [
  [/^\/bienestar\/comunidad/, 'comunidad'],
  [/^\/comunidad/, 'comunidad'],
  [/^\/bienestar/, 'bienestar'],
  [/^\/mentoria/, 'mentoria'],
  [/^\/mentor$/, 'norman'],
  [/^\/(programas$|module\/|lesson\/)/, 'programa'],
];
export const puertaDeRuta = (ruta: string): string | null => RUTAS.find(([r]) => r.test(ruta))?.[1] ?? null;

/** La que está cerrada en esta ruta. Sin lectura todavía (null) no se cierra nada: lo privado ya lo cuida la base. */
export function cerradaEn(ruta: string, puertas: Puerta[] | null): Puerta | null {
  const id = puertaDeRuta(ruta);
  return puertas?.find((p) => p.id === id && !p.abierta) ?? null;
}

export type Motivo = 'administrador' | 'persona_abierta' | 'persona_cerrada' | 'todos' | 'nivel' | 'cerrada';
export const MOTIVO: Record<Motivo, string> = {
  administrador: 'Abierta, por ser del equipo que administra',
  persona_abierta: 'Abierta solo para esta persona',
  persona_cerrada: 'Cerrada solo para esta persona',
  todos: 'Abierta para todos',
  nivel: 'Abierta por su nivel',
  cerrada: 'Cerrada',
};
export const estaAbierta = (m: Motivo) => m !== 'cerrada' && m !== 'persona_cerrada';

// ─── Historial ───────────────────────────────────────────────────────────────
type Valores = Record<string, unknown> | undefined;
export interface Cambio { action: string; metadata?: { antes?: Valores; despues?: Valores } | null }

const MARCAS: Record<string, string> = { is_superadmin: 'SuperAdmin', is_admin: 'Administrador', is_mentor: 'Mentor', full_admin_panel: 'Panel completo' };

/** Un cambio de acceso, en una frase. null = no es uno de estos. */
export function leerCambio(c: Cambio, puertas: Record<string, string> = {}): string | null {
  const antes = c.metadata?.antes, d = c.metadata?.despues;
  const puerta = (v: Valores) => puertas[String(v?.door_id)] ?? String(v?.door_id ?? 'Una puerta');
  switch (c.action) {
    case 'acceso_access_door_people':
      return d ? `${puerta(d)}: ${d.abierta ? 'abierta' : 'cerrada'} para esta persona` : `${puerta(antes)}: vuelve a la regla general`;
    case 'acceso_access_door_requests':
      return `${puerta(d)}: ${d?.estado === 'aprobada' ? 'entrada aprobada' : d?.estado === 'rechazada' ? 'entrada no aprobada' : 'pidió entrar'}`;
    case 'acceso_access_doors':
      return antes?.abierta !== d?.abierta ? (d?.abierta ? 'Puerta abierta para todos' : 'Puerta cerrada para todos') : 'Cambió quién puede abrir esta puerta';
    case 'acceso_user_memberships':
      return !d ? 'Membresía borrada' : !antes ? 'Acceso nuevo' : antes.status !== d.status ? 'Acceso anterior cerrado' : 'Cambió la fecha o el tipo de su acceso';
    case 'acceso_sales_closers':
      return d?.activo ? 'Entra a Ventas como closer' : 'Ya no entra a Ventas';
    case 'acceso_community_spaces':
      return d?.puerta ? 'Sala con puerta propia' : 'Sala sin puerta propia';
    case 'acceso_profiles':
      return Object.keys(MARCAS).filter((k) => !!antes?.[k] !== !!d?.[k]).map((k) => `${MARCAS[k]}: ${d?.[k] ? 'sí' : 'no'}`).join('. ') || null;
    default: return null;
  }
}

// ─── Avalon ──────────────────────────────────────────────────────────────────
export const PREGUNTAS = ['¿Qué lideras?', '¿Qué peso cargas hoy?', '¿A qué te comprometes?'] as const;
export const DIAS_DEL_RETO = 21;

export type Victoria = 'fisica' | 'mental' | 'espiritual';
export const VICTORIAS: { id: Victoria; titulo: string; detalle: string }[] = [
  { id: 'fisica', titulo: 'Física', detalle: 'Moviste el cuerpo o lo cuidaste.' },
  { id: 'mental', titulo: 'Mental', detalle: 'Aprendiste algo o decidiste con calma.' },
  { id: 'espiritual', titulo: 'Espiritual', detalle: 'Hiciste silencio, oraste o agradeciste.' },
];
export type DiaDeVictorias = { dia: string } & Record<Victoria, boolean>;

/** Día 1 = el día en que empezó. Después del 21 el reto terminó, pero se puede seguir marcando. */
export const diaDelReto = (inicio: string, hoy: string) => Math.max(1, dayNumberOf(hoy) - dayNumberOf(inicio) + 1);

/** Días con las tres, dentro de los 21. Igual que `avalon_grupo` en la base. */
export function diasCompletos(dias: DiaDeVictorias[], inicio: string): number {
  return dias.filter((d) => d.fisica && d.mental && d.espiritual && dayNumberOf(d.dia) >= dayNumberOf(inicio)
    && dayNumberOf(d.dia) - dayNumberOf(inicio) < DIAS_DEL_RETO).length;
}

export const ESFERAS: { titulo: string; lugares: { titulo: string; ruta: string }[] }[] = [
  { titulo: 'Cuerpo', lugares: [{ titulo: 'Movimiento', ruta: '/bienestar/movimiento' }, { titulo: 'Sueño', ruta: '/bienestar/sueno' }, { titulo: 'Nutrición', ruta: '/bienestar/nutricion' }] },
  { titulo: 'Mente', lugares: [{ titulo: 'Meditación', ruta: '/bienestar/meditacion' }, { titulo: 'Respirar', ruta: '/bienestar/respiracion' }, { titulo: 'Cómo piensas', ruta: '/bienestar/pensar' }] },
  { titulo: 'Relaciones', lugares: [{ titulo: 'Comunidad', ruta: '/bienestar/comunidad' }, { titulo: 'Diario', ruta: '/bienestar/diario' }] },
  { titulo: 'Dinero', lugares: [{ titulo: 'Mi Norte', ruta: '/norte' }, { titulo: 'Mi mentoría', ruta: '/mentoria' }] },
];
