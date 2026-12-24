/**
 * Preparar — la mentoría, el lunes y el anuncio salen de lo que ya sabemos.
 *
 * Lógica pura: quién sigue, qué tema toca, a qué perfil hablarle, y la sesión de
 * una persona armada con sus acuerdos, sus temas y la guía de su semana.
 */
import { PERFILES, TEMAS_LUNES, type Momento, type PerfilCliente } from '@/data/fabrica';
import { PREGUNTAS_TEMA, PRIMERA_SESION, SEMANAS } from '@/data/fabricaMentorias';
import { SESSION_TOPICS, type SessionTopic } from '@/data/sessionTopics';
import type { BoardSourceClient } from '@/lib/admin/boardLogic';
import { BRIEF_MIN_CLIENTS, matchSessionTopics, PERIODOS, type Periodo, type TemaHablado } from '@/lib/memoryLogic';
import { parseDay } from '@/lib/mentorPrepLogic';

const DIA = 86_400_000;
type Sesion = { user_id: string; summary: string | null; key_topics: string[] | null; created_at: string };

// ─── Mentoría: quién sigue ───────────────────────────────────────────────────
/** Primero los propios; dentro de ellos, quien lleva entre 5 y 30 días sin sesión. */
export function quienSigue(clientes: BoardSourceClient[], sesiones: Sesion[], yo: string | null, ahora = Date.now()) {
  return clientes.map((c) => {
    const suyas = sesiones.filter((s) => s.user_id === c.user_id).sort((a, b) => b.created_at.localeCompare(a.created_at));
    const ultima = Math.max(...[c.last_session_date, suyas[0]?.created_at].map((f) => parseDay(f)?.getTime() ?? 0));
    const dias = ultima ? Math.max(0, Math.floor((ahora - ultima) / DIA)) : null;
    const temas = matchSessionTopics(suyas[0]?.key_topics ?? []).slice(0, 2);
    const orden = dias == null ? 3 : dias < 5 ? 1 : dias <= 30 ? 0 : 2;
    const hace = dias == null ? 'Aún no tiene su primera sesión' : dias === 0 ? 'Su última sesión fue hoy' : `Hace ${dias} ${dias === 1 ? 'día' : 'días'} de su última sesión`;
    return { id: c.user_id, nombre: c.name?.trim() || 'Cliente', detalle: [hace, temas.join(' y ')].filter(Boolean).join('. '), mio: c.mentor_id === yo, orden, dias: dias ?? 0 };
  }).sort((a, b) => Number(b.mio) - Number(a.mio) || a.orden - b.orden || b.dias - a.dias);
}

/** Los temas de sus últimas sesiones, del más reciente al más viejo. */
export const temasDe = (resumenes: { key_topics?: string[] | null }[]): SessionTopic[] =>
  [...new Set(resumenes.slice(0, 4).flatMap((r) => matchSessionTopics(r.key_topics ?? [])))];

/** La IA mezcla preguntas con etiquetas y notas para el mentor: aquí quedan solo las preguntas. */
export const soloPreguntas = (xs: string[]): string[] => [...new Set(xs.flatMap((x) => x.match(/¿[^¿?]+\?/g)?.slice(0, 1) ?? []))];

/** Una hora con esta persona. Lo que se dice sale de sus acuerdos, sus temas y su semana. */
export function armarSesion(i: {
  primera: boolean; semana: number; temas: SessionTopic[]; abiertos: string[]; preguntas: string[]; proxima?: string | null;
}): Momento[] {
  if (i.primera) return PRIMERA_SESION;
  const guia = SEMANAS[i.semana - 1];
  const [tema, otro] = i.temas;
  const del = (t?: SessionTopic) => PREGUNTAS_TEMA.find((x) => x.nombre === t);
  const suyas = soloPreguntas(i.preguntas).slice(0, 2);
  const preguntas = [...new Set([...suyas, ...(del(tema)?.preguntas.slice(0, 2) ?? []), ...(del(otro)?.preguntas.slice(0, 1) ?? []), ...(guia?.preguntas ?? [])])].slice(0, 4);
  const pensar = del(tema)?.pensar[0];
  return [
    {
      titulo: 'Para abrir', minutos: 5,
      decir: `Qué bueno verte. Antes de empezar, ¿cómo vienes hoy?\n\n${tema ? `La última vez hablamos de ${tema.toLowerCase()}. ¿Qué ha cambiado desde entonces?` : '¿Qué ha cambiado desde la última vez?'}`,
      nota: i.proxima?.trim() ? `Para hoy quedó: ${i.proxima.trim()}` : undefined,
    },
    {
      titulo: 'Lo que quedó pendiente', minutos: 10,
      decir: i.abiertos.length
        ? `Revisemos juntos lo que quedó de la última vez.\n\n${i.abiertos.slice(0, 3).map((a) => `«${a}»`).join('\n\n')}\n\n¿Qué pasó con esto? ¿Qué lo hizo fácil o difícil?`
        : 'Cuéntame algo que hayas hecho distinto desde que hablamos, aunque sea pequeño.',
      nota: i.abiertos.length ? 'Si no lo hizo, pregunta qué pasó. No lo regañes ni lo justifiques.' : undefined,
    },
    { titulo: 'El centro de la sesión', minutos: 25, decir: preguntas.join('\n\n') || '¿Qué es lo más importante que quieres mirar hoy?', nota: 'Con una que abra basta. No hace falta hacerlas todas.' },
    ...(guia
      ? [{ titulo: 'El ejercicio', minutos: 12, decir: guia.ejercicio, nota: `Es el de la semana ${i.semana}. Cámbialo si hoy pide otra cosa.` }]
      : [{ titulo: 'Para que vea cómo lo piensa', minutos: 12, decir: pensar ?? '¿Qué estás dando por hecho aquí? ¿De dónde sale eso?' }]),
    { titulo: 'Con qué se va', minutos: 8, decir: `${guia ? `${guia.tarea}\n\n` : ''}Dime con tus palabras qué te llevas y qué vas a hacer esta semana. ¿Qué día y a qué hora?`, nota: 'Escríbelo tal cual lo diga. Con eso abre la próxima.' },
  ];
}

// ─── El lunes ────────────────────────────────────────────────────────────────
export const LUNES = 'Lunes. ';
/** El tema más repetido que no se haya dado en el último mes. El duelo no se propone solo. */
export function temaDelLunes(temas: Record<Periodo, TemaHablado[]>, dados: { tema: string; created_at: string }[], ahora = Date.now()): TemaHablado {
  const todos = PERIODOS.flatMap(({ id }) => temas[id]).filter((t) => t.topic !== 'Duelo y pérdidas');
  const reciente = (t: TemaHablado) => dados.some((d) => {
    const dias = (ahora - new Date(d.created_at).getTime()) / DIA;
    return d.tema === LUNES + t.topic && dias > 7 && dias < 30;
  });
  return todos.find((t) => !reciente(t)) ?? todos[0] ?? { topic: SESSION_TOPICS[3], personas: [], de: 'base' };
}

export interface ParteLunes { segundos: string; voz: string; pantalla: string }

/**
 * En la sala están las mismas personas de las mentorías: aunque se le pida no contar casos,
 * la IA calca detalles de los resúmenes. Por eso aquí no viaja ninguno, solo los conteos.
 */
export function mensajesParaLunes(tema: string, sesiones: Pick<Sesion, 'user_id' | 'key_topics'>[]): { role: 'system' | 'user'; content: string }[] {
  const base = TEMAS_LUNES.find((t) => t.nombre === tema);
  const cruces = temasQueSeCruzan(tema, sesiones);
  const preguntas = PREGUNTAS_TEMA.find((t) => t.nombre === tema)?.preguntas ?? [];
  return [
    {
      role: 'system',
      content: [
        'Preparas la sesión grupal de mentalidad de los lunes de Polaris. La dicta Norman, en voz alta, ante empresarios.',
        'Voz: español neutro, de ustedes, frases cortas, escenas concretas, calma. La idea que sostiene todo es «Persigue el estado, no el resultado».',
        'Los ejemplos son escenas de un día cualquiera que vive casi todo el que dirige algo: una comida, un mensaje, un domingo, una reunión. Sin pasado, oficio, ciudad, enfermedad ni cifras.',
        'Nunca digas que algo salió de una mentoría. Nada de lenguaje médico, clínico o de guerra, ni promesas. No saludes por la hora.',
      ].join('\n'),
    },
    {
      role: 'user',
      content: [
        `Tema: ${tema}.`,
        base ? `La idea: ${base.idea}` : '',
        tema === 'Duelo y pérdidas' ? 'Es un tema delicado: acompaña, no exijas que nadie hable.' : '',
        cruces.length ? `En este grupo el tema viene junto con: ${cruces.join('; ')}. Que los dos ejemplos toquen ese cruce, sin decir los números.` : '',
        preguntas.length ? `Preguntas que lo abren:\n${preguntas.slice(0, 5).join('\n')}` : '',
        `Responde solo con un objeto JSON válido, sin nada antes ni después:
{"partes":[{"titulo":"Para abrir","decir":"palabra por palabra","nota":"consejo corto para quien dirige"}]}
Son cinco partes, en este orden: "Para abrir", "Un ejemplo", "Otro ejemplo", "La pregunta para la sala", "Para la semana". Entre 60 y 120 palabras cada una.`,
      ].filter(Boolean).join('\n\n'),
    },
  ];
}

/** «Familia y pareja, en 6 personas». Solo lo que comparten tres o más. */
export function temasQueSeCruzan(tema: string, sesiones: Pick<Sesion, 'user_id' | 'key_topics'>[]): string[] {
  const con = new Set(sesiones.filter((s) => s.key_topics?.includes(tema)).map((s) => s.user_id));
  return SESSION_TOPICS.filter((t) => t !== tema)
    .map((t) => ({ t, n: new Set(sesiones.filter((s) => con.has(s.user_id) && s.key_topics?.includes(t)).map((s) => s.user_id)).size }))
    .filter((x) => x.n >= BRIEF_MIN_CLIENTS).sort((x, y) => y.n - x.n).slice(0, 3).map((x) => `${x.t}, en ${x.n} personas`);
}
/** null si llegó cortada: no se guarda a medias. */
export function leerLunes(salida: string): ParteLunes[] | null {
  try {
    const o = JSON.parse(salida.slice(salida.indexOf('{'), salida.lastIndexOf('}') + 1));
    const t = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    const partes = (Array.isArray(o?.partes) ? o.partes : [])
      .map((p: any) => ({ segundos: t(p?.titulo, 80), voz: t(p?.decir, 2000), pantalla: t(p?.nota, 400) })).filter((p: ParteLunes) => p.segundos && p.voz);
    return partes.length >= 4 ? partes : null;
  } catch { return null; }
}

// ─── El anuncio ──────────────────────────────────────────────────────────────
export const ANUNCIO = 'Anuncio. ';
/** «Quien se está levantando» no se pauta. */
export const sePauta = (p: PerfilCliente): boolean => p.nombre !== 'Quien se está levantando';
const LE_HABLA_A: Record<SessionTopic, string> = {
  'Propósito e identidad': 'Quien ya llegó', 'Familia y pareja': 'Quien ya llegó', 'Espiritualidad y materia': 'Quien ya llegó', 'Duelo y pérdidas': 'Quien ya llegó',
  'Cuerpo y energía': 'Quien carga con todo', 'Regulación emocional': 'Quien carga con todo', 'Sobrecarga y delegación': 'Quien carga con todo',
  'Liderazgo y límites': 'Quien carga con todo', 'Acuerdos y negociación': 'Quien carga con todo', Dinero: 'Quien carga con todo',
  'Autosabotaje y creencias': 'Quien sabe que da para más', 'Distracciones y escapes': 'Quien sabe que da para más',
};
export const perfilDe = (tema: SessionTopic): number => PERFILES.findIndex((p) => p.nombre === LE_HABLA_A[tema]);
/** De lo que más se habla, lo que mejor le llega a este perfil. */
export function temaDelAnuncio(temas: Record<Periodo, TemaHablado[]>, perfil?: number): TemaHablado {
  const todos = PERIODOS.flatMap(({ id }) => temas[id]).filter((t) => t.topic !== 'Duelo y pérdidas');
  return todos.find((t) => perfil == null || perfilDe(t.topic) === perfil) ?? todos[0] ?? { topic: SESSION_TOPICS[3], personas: [], de: 'base' };
}