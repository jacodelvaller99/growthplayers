/**
 * flujoLogic — lógica pura del panel del equipo: qué toca decidir hoy, la
 * ficha de ocho partes de cada mentoría, los acuerdos en una sola lista y el
 * buscador. Sin IO: se prueba con datos.
 */
import type { BoardClient } from '@/lib/admin/boardLogic';
import type { AdminMentorshipSession, AdminMentorshipTask } from '@/lib/admin/queries';
import type { UserMembership } from '@/lib/admin/types';
import type { MemorySummaryRow, SessionDigest } from '@/lib/memoryLogic';
import type { MentorTask } from '@/lib/mentorExecutionLogic';
import { formatDay, parseDay } from '@/lib/mentorPrepLogic';

const DIA = 86_400_000;
const limpio = (t: unknown): string => (typeof t === 'string' ? t.trim() : '');
const renglones = (a: unknown): string => (Array.isArray(a) ? a.map(limpio).filter(Boolean).join('\n') : '');

// ─── Hoy ─────────────────────────────────────────────────────────────────────
export interface Decision {
  id: string;
  titulo: string;
  detalle: string;
  boton: string;
  ruta: string;
  /** Con verla basta: abrirla la da por atendida (las demás salen solas al resolverse). */
  bastaConVer?: boolean;
}

export function decisionesDeHoy(i: {
  clientes: BoardClient[];
  vencen?: { userId: string; nombre: string; expira: string }[];
  grabacion?: { id: string; nombre: string | null; fecha: string | null; segundos: number | null } | null;
  ficha?: { id: string; nombre: string | null } | null;
  reportes?: number;
  temaLunes?: { indice: number; nombre: string } | null;
  /** Videos en camino (lib/admin/contenidoLogic.ts). */
  piezas?: { id: string; estado: string }[];
  /** La cuota vencida más vieja (lib/admin/ventasLogic.ts). */
  cobro?: { id: string; cliente: string; monto: string; dias: number; mas: number } | null;
  /** A quién volver a llamar ya: atrasada, de hoy o sin fecha. */
  seguimiento?: { id: string; cliente: string; cuando: string; mas: number } | null;
  ahora?: number;
}): Decision[] {
  const ahora = i.ahora ?? Date.now();
  const out: Decision[] = [];
  if (i.ficha) {
    out.push({
      id: `ficha:${i.ficha.id}`,
      titulo: `Aprueba la ficha de ${limpio(i.ficha.nombre) || 'tu sesión'}.`,
      detalle: 'Ya leímos la grabación. Falta lo que viste tú.',
      boton: 'REVISAR', ruta: `/admin/grabacion/${i.ficha.id}`,
    });
  }
  const c = i.clientes.find((x) => x.stage !== 'onPlan');
  if (c) {
    const copia = {
      review: { titulo: `Mira lo de ${c.name}.`, detalle: `${c.reason}.` },
      new: { titulo: `Agenda con ${c.name}.`, detalle: 'Aún no tiene su primera sesión.' },
      silent: {
        titulo: `Escríbele a ${c.name}.`,
        detalle: c.daysSilent == null ? 'Nunca ha registrado cómo está.' : `Lleva ${c.daysSilent} días sin registrarse.`,
      },
      onPlan: { titulo: '', detalle: '' },
    }[c.stage];
    out.push({
      id: `cliente:${c.user_id}`, ...copia,
      boton: c.stage === 'silent' ? 'CÓMO HABLARLE' : 'VER SU FICHA',
      ruta: `/admin/cliente/${c.user_id}`, bastaConVer: true,
    });
  }
  const v = (i.vencen ?? []).find((x) => new Date(x.expira).getTime() - ahora <= 7 * DIA);
  if (v) {
    const vencido = new Date(v.expira).getTime() < ahora;
    out.push({
      id: `acceso:${v.userId}`,
      titulo: `Renueva el acceso de ${v.nombre}.`,
      detalle: `${vencido ? 'Venció' : 'Vence'} el ${formatDay(v.expira, false)}.`,
      boton: 'VER SU CUENTA', ruta: `/admin/cliente/${v.userId}?v=cuenta`,
    });
  }
  if (i.cobro) {
    const { cliente, monto, dias, mas } = i.cobro;
    out.push({
      id: `cobro:${i.cobro.id}`,
      titulo: `Cóbrale a ${cliente}.`,
      detalle: `Debe ${monto} desde hace ${dias} ${dias === 1 ? 'día' : 'días'}.${mas ? ` Hay ${mas} ${mas === 1 ? 'cuota vencida más' : 'cuotas vencidas más'}.` : ''}`,
      boton: 'VER COBROS', ruta: '/admin/tablero?v=cobros', bastaConVer: true,
    });
  }
  if (i.seguimiento) {
    const { id, cliente, cuando, mas } = i.seguimiento;
    out.push({
      id: `seguimiento:${id}`,
      titulo: `Vuelve a llamar a ${cliente}.`,
      detalle: `${cuando}.${mas ? ` Hay ${mas} ${mas === 1 ? 'persona más' : 'personas más'} por llamar.` : ''}`,
      boton: 'VER LLAMADAS', ruta: '/admin/tablero?v=llamadas', bastaConVer: true,
    });
  }
  if (i.grabacion) {
    const min = i.grabacion.segundos ? Math.round(i.grabacion.segundos / 60) : null;
    out.push({
      id: `grabacion:${i.grabacion.id}`,
      titulo: '¿De quién es esta sesión?',
      detalle: `${[limpio(i.grabacion.nombre), i.grabacion.fecha ? formatDay(i.grabacion.fecha, false) : '', min ? `${min} minutos` : '']
        .filter(Boolean).join(', ') || 'Grabación sin nombre'}.`,
      boton: 'ELEGIR CLIENTE', ruta: `/admin/grabacion/${i.grabacion.id}`,
    });
  }
  if (i.reportes) {
    out.push({
      id: 'reportes',
      titulo: i.reportes === 1 ? 'Alguien reportó una publicación.' : `Hay ${i.reportes} publicaciones reportadas.`,
      detalle: 'Decide si se queda o se quita.',
      boton: 'REVISAR', ruta: '/admin/comunidad',
    });
  }
  const deUna = (estado: string) => (i.piezas ?? []).filter((p) => p.estado === estado);
  for (const [ps, una, varias, detalle] of [
    [deUna('por_publicar'), 'Hay un video listo.', 'videos listos.', 'Míralo y publícalo.'],
    [deUna('propuesta'), 'Hay un video por aprobar.', 'videos por aprobar.', 'Si suena a Polaris, se graba.'],
  ] as const) {
    if (!ps.length) continue;
    out.push({
      id: `video:${ps.map((p) => p.id).join()}`,
      titulo: ps.length === 1 ? una : `Hay ${ps.length} ${varias}`, detalle, boton: 'REVISAR',
      ruta: ps.length === 1 ? `/admin/fabrica?u=pieza&id=${ps[0]!.id}` : '/admin/fabrica?u=camino',
    });
  }
  if (i.temaLunes) {
    out.push({
      id: `lunes:${i.temaLunes.indice}`,
      titulo: `El lunes, ${i.temaLunes.nombre.toLowerCase()}.`,
      detalle: 'Se está repitiendo en las sesiones.',
      boton: 'VER EL GUION', ruta: `/admin/fabrica?u=lunes&i=${i.temaLunes.indice}`, bastaConVer: true,
    });
  }
  return out;
}

// ─── Accesos ─────────────────────────────────────────────────────────────────
/** Quién se queda sin acceso en `dias` (o ya venció y sigue activo). Una fila por
 * persona, con su fecha más lejana; si alguna membresía no vence, no aparece. */
export function accesosPorVencer(ms: UserMembership[], ahora = Date.now(), dias = 30) {
  const porPersona = new Map<string, UserMembership[]>();
  for (const m of ms) {
    if (m.status !== 'active') continue;
    porPersona.set(m.user_id, [...(porPersona.get(m.user_id) ?? []), m]);
  }
  const out: { userId: string; nombre: string; expira: string }[] = [];
  for (const [userId, lista] of porPersona) {
    if (lista.some((m) => !m.expires_at)) continue;
    const expira = lista.map((m) => m.expires_at!).sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0]!;
    if (new Date(expira).getTime() - ahora <= dias * DIA) out.push({ userId, nombre: lista[0]!.user_name ?? 'Cliente', expira });
  }
  return out.sort((a, b) => new Date(a.expira).getTime() - new Date(b.expira).getTime());
}

/** Renovar suma 30 días a lo que le queda; si ya venció, cuenta desde hoy. */
export function nuevaFechaDeAcceso(expira: string | null | undefined, ahora = Date.now()): string {
  const base = Math.max(ahora, expira ? new Date(expira).getTime() || 0 : 0);
  return new Date(base + 30 * DIA).toISOString();
}

// ─── Plan de la sesión ───────────────────────────────────────────────────────
export interface ItemPlan { text: string; week: number | null; source: string; done: boolean }

/** action_plan es jsonb con formas distintas (texto suelto u objeto): aquí se vuelve una sola. */
export function itemsDelPlan(s: Pick<AdminMentorshipSession, 'action_plan' | 'week'>): ItemPlan[] {
  return (s.action_plan ?? []).map((it) => {
    const o = (typeof it === 'object' && it ? it : {}) as Record<string, unknown>;
    return {
      text: typeof it === 'string' ? it.trim() : limpio(o.title) || limpio(o.task) || limpio(o.text),
      week: (o.week as number | null | undefined) ?? s.week ?? null,
      source: limpio(o.source) || 'manual',
      done: Boolean(o.done),
    };
  });
}

/** La IA propone (`auto`); aprobar los deja como acuerdos del mentor y ya no se reescriben solos. */
export const aprobarPlan = (items: ItemPlan[]): ItemPlan[] =>
  items.map((x) => (x.source === 'auto' ? { ...x, source: 'manual' } : x));

export const porAprobar = (s: Pick<AdminMentorshipSession, 'action_plan' | 'week'>): boolean =>
  itemsDelPlan(s).some((x) => x.source === 'auto' && x.text);

/** Lo corregido a mano reemplaza la lista, pero lo que ya estaba cumplido sigue cumplido. */
export function planCorregido(actual: ItemPlan[], texto: string, week: number | null): ItemPlan[] {
  return lineas(texto).map((text) => {
    const previo = actual.find((x) => norm(x.text) === norm(text));
    return { text, week: previo?.week ?? week, source: 'manual', done: previo?.done ?? false };
  });
}

/** Un renglón por idea; quita viñetas y números que alguien escriba o pegue. */
export const lineas = (texto: string): string[] =>
  texto.split('\n').map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean);

// ─── La ficha de ocho partes ─────────────────────────────────────────────────
export interface Ficha {
  resumen: string;
  fecha: string;
  tono: string;
  hablado: string;
  descubrio: string;
  compromisos: string;
  pendiente: string;
  proxima: string;
  notas: string;
}

/** El resumen que le toca a una sesión. Lo escrito se enlaza por id; lo grabado
 * en Plaud, por el texto (la sesión guarda ese mismo resumen como notas). */
export function resumenDeSesion(s: Pick<AdminMentorshipSession, 'id' | 'notes'>, todos: MemorySummaryRow[]): MemorySummaryRow | null {
  return todos.find((r) => r.source_id === s.id)
    ?? todos.find((r) => r.source_type === 'plaud' && !!limpio(r.summary) && limpio(r.summary) === limpio(s.notes))
    ?? null;
}

export function armarFicha(
  s: AdminMentorshipSession,
  digest: SessionDigest | null | undefined,
  resumen: MemorySummaryRow | null,
  mentor: string | null,
  grabacion?: string | null,
): Ficha {
  const notas = limpio(s.notes);
  return {
    resumen: limpio(digest?.summary) || limpio(resumen?.summary),
    fecha: [
      formatDay(s.session_date ?? s.created_at),
      s.week ? `semana ${s.week}` : '',
      mentor ? `lo atiende ${mentor}` : '',
    ].filter(Boolean).join(', '),
    tono: limpio(resumen?.emotional_tone),
    hablado: renglones(digest?.talked) || renglones(resumen?.key_topics),
    descubrio: renglones(digest?.improve),
    compromisos: itemsDelPlan(s).map((x) => x.text).filter(Boolean).join('\n'),
    pendiente: renglones(resumen?.unresolved_questions),
    proxima: limpio(resumen?.suggested_next_focus),
    notas: [notas, limpio(grabacion) ? `Grabación completa:\n${limpio(grabacion)}` : ''].filter(Boolean).join('\n\n'),
  };
}

export const tituloDeSesion = (s: Pick<AdminMentorshipSession, 'week' | 'session_date' | 'created_at'>): string =>
  s.week ? `Semana ${s.week}` : `Sesión del ${formatDay(s.session_date ?? s.created_at, false)}`;

/** Más reciente primero, por la fecha en que pasó. Sin notas ni plan no hay ficha. */
export function fichasDe(sesiones: AdminMentorshipSession[]): AdminMentorshipSession[] {
  const t = (s: AdminMentorshipSession) => (parseDay(s.session_date) ?? parseDay(s.created_at))?.getTime() ?? 0;
  return sesiones.filter((s) => limpio(s.notes) || itemsDelPlan(s).some((x) => x.text)).sort((a, b) => t(b) - t(a));
}

// ─── Acuerdos: plan + tareas + compromisos, una sola lista ───────────────────
export type Origen =
  | { tipo: 'plan'; sesion: string; indice: number }
  | { tipo: 'tarea'; id: string }
  | { tipo: 'semana'; id: string };

export interface Acuerdo { key: string; texto: string; cuando: string; hecho: boolean; origenes: Origen[] }

export function juntarAcuerdos(
  sesiones: AdminMentorshipSession[], tareas: MentorTask[], semanales: AdminMentorshipTask[],
): Acuerdo[] {
  const por = new Map<string, Acuerdo>();
  // Repetido = mismo texto. Se marcan todos sus orígenes a la vez: si no, el
  // que quedara abierto volvería a salir en la lista.
  const agregar = (texto: string, cuando: string, hecho: boolean, origen: Origen) => {
    const key = norm(texto);
    // La IA a veces anota que no hubo acuerdos como si fuera uno.
    if (!key || /^(ningun[oa]?|no se registr\w+|sin (compromisos|acuerdos))\b/.test(key)) return;
    const ya = por.get(key);
    if (!ya) { por.set(key, { key, texto: texto.trim(), cuando, hecho, origenes: [origen] }); return; }
    ya.origenes.push(origen);
    ya.hecho = ya.hecho || hecho;
  };
  for (const s of fichasDe(sesiones)) {
    itemsDelPlan(s).forEach((x, indice) => agregar(x.text, tituloDeSesion(s), x.done, { tipo: 'plan', sesion: s.id, indice }));
  }
  for (const t of semanales) agregar(t.title, t.week ? `Semana ${t.week}` : '', t.completed, { tipo: 'semana', id: t.id });
  for (const t of tareas) {
    if (!t.id || t.status === 'canceled') continue;
    agregar(t.title, 'Seguimiento', t.status === 'completed', { tipo: 'tarea', id: t.id });
  }
  return [...por.values()];
}

// ─── Cómo está ───────────────────────────────────────────────────────────────
export interface CheckInCorto { date: string; energy: number; clarity: number; stress: number; sleep: number }

export function comoEsta(checkIns: CheckInCorto[], ahora = Date.now()): { titulo: string; detalle: string; promedio: CheckInCorto | null } {
  const ultimo = checkIns.map((c) => c.date).sort().at(-1);
  if (!ultimo) {
    return { titulo: 'Aún no sabemos cómo está.', detalle: 'No ha registrado ningún día. Pídele que lo haga antes de colgar.', promedio: null };
  }
  const dias = Math.floor((ahora - (parseDay(ultimo)?.getTime() ?? ahora)) / DIA);
  const semana = checkIns.filter((c) => ahora - (parseDay(c.date)?.getTime() ?? 0) <= 7 * DIA + DIA / 2);
  if (semana.length === 0) {
    return { titulo: `Lleva ${dias} días sin registrarse.`, detalle: 'Escríbele antes de la sesión. Pregúntale qué cambió.', promedio: null };
  }
  const media = (k: 'energy' | 'clarity' | 'stress' | 'sleep') => semana.reduce((n, c) => n + (c[k] ?? 0), 0) / semana.length;
  const promedio = { date: ultimo, energy: media('energy'), clarity: media('clarity'), stress: media('stress'), sleep: media('sleep') };
  const [titulo, detalle] =
    promedio.sleep <= 4 ? ['Durmió mal esta semana.', 'Pregúntale por el descanso antes que por el negocio.']
    : promedio.stress >= 7 ? ['Viene con mucha carga.', 'Empieza por bajar el ritmo. Una sola cosa a la vez.']
    : promedio.energy <= 4 ? ['Está con poca energía.', 'Pregúntale qué se la está quitando.']
    : ['Está bien esta semana.', 'Buen momento para pedirle algo que le cueste.'];
  return { titulo, detalle, promedio };
}

// ─── Buscar ──────────────────────────────────────────────────────────────────
export interface Destino { titulo: string; claves: string; ruta: string }

export function norm(t: string): string {
  return t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

/** Todas las palabras tienen que aparecer en el nombre o en sus palabras clave. Máximo seis. */
export function buscarDestinos(q: string, destinos: Destino[]): Destino[] {
  const palabras = norm(q).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return [];
  return destinos.filter((d) => {
    const donde = norm(`${d.titulo} ${d.claves}`);
    return palabras.every((p) => donde.includes(p));
  }).slice(0, 6);
}
