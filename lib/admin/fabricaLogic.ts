/**
 * Fábrica — convierte los textos de data/fabrica*.ts en hojas iguales entre sí:
 * lo que se lee queda abierto y el resto plegado. La pantalla y Buscar salen de aquí.
 */
import { PERFILES, SI_ALGUIEN_SE_QUIEBRA, TEMAS_LUNES, type Momento, type Parte, type PerfilCliente } from '@/data/fabrica';
import { KITS_ANUNCIO } from '@/data/fabricaAnuncios';
import {
  ANTES, DESPUES, GUIONES, PREGUNTAS_TEMA, PRIMERA_SESION, SEMANAS, SITUACIONES, type Situacion,
} from '@/data/fabricaMentorias';
import type { Destino } from '@/lib/admin/flujoLogic';

export interface Hoja {
  /** Cómo aparece en la lista. */
  nombre: string;
  enLista?: string;
  titulo: string;
  detalle?: string;
  /** Abierto, en orden. `nota` es para quien dirige y no se lee. */
  abierto: { parte: Parte; nota?: string }[];
  /** Lo abierto se lee en voz alta. */
  voz?: boolean;
  pliegues: { titulo: string; partes: Parte[] }[];
}
export type Uso = 'primera' | 'guion' | 'semana' | 'dificil' | 'preguntas' | 'preparar' | 'lunes' | 'anuncio';

const juntar = (xs: string[]) => xs.join('\n\n');
const total = (g: Momento[]) => g.reduce((a, m) => a + m.minutos, 0);
const momentos = (g: Momento[]): Hoja['abierto'] =>
  g.map((m, n) => ({ parte: [`${n + 1}. ${m.titulo} · ${m.minutos} min`, m.decir], nota: m.nota }));
const comoEs = (p: PerfilCliente): Hoja['pliegues'][number] => ({
  titulo: 'Cómo es esta persona',
  partes: [
    ['Quién es', p.quien], ['Qué hay debajo', p.debajo], ['Cómo hablarle', p.hablar],
    ['Qué evitar', p.evitar], ['Por dónde entra', p.ruta],
  ],
});
const situacion = (x: Situacion): Parte[] =>
  [['Di esto', x.decir], ['Evita', x.evitar], ['Después', x.seguir], ['Qué puede haber debajo', x.debajo]];
const RIESGO: Hoja['pliegues'][number] = { titulo: 'Si hay riesgo o violencia', partes: situacion(SITUACIONES[SITUACIONES.length - 1]!) };

export const HOJAS: Record<Uso, Hoja[]> = {
  primera: [{
    nombre: 'La primera sesión',
    titulo: 'La primera hora con alguien nuevo.',
    detalle: `${total(PRIMERA_SESION)} minutos, palabra por palabra.`,
    abierto: momentos(PRIMERA_SESION), voz: true, pliegues: [RIESGO],
  }],
  guion: PERFILES.map((p, i) => ({
    nombre: p.nombre, enLista: p.frase, titulo: `${p.nombre}.`,
    detalle: `${total(GUIONES[i]!.guion)} minutos, palabra por palabra.`,
    abierto: momentos(GUIONES[i]!.guion), voz: true,
    pliegues: [{ titulo: 'En corto', partes: p.mentoria }, comoEs(p), RIESGO],
  })),
  semana: SEMANAS.map((x, i) => ({
    nombre: `${i + 1}. ${x.nombre}`, titulo: x.objetivo, detalle: `Semana ${i + 1}. ${x.nombre}.`,
    abierto: [
      { parte: ['Para abrir', x.abrir] }, { parte: ['Cinco preguntas', juntar(x.preguntas)] },
      { parte: ['El ejercicio', x.ejercicio] }, { parte: ['La tarea', x.tarea] },
    ],
    voz: true,
    pliegues: [
      { titulo: 'Si se traba', partes: [['Di esto', x.atascado]] },
      { titulo: 'En qué fijarte', partes: [['Mientras habla', x.escuchar], ['Señal de avance', x.avance]] },
      RIESGO,
    ],
  })),
  dificil: SITUACIONES.map((x, i) => {
    const [di, ...resto] = situacion(x);
    return { nombre: x.nombre, titulo: `${x.nombre}.`, abierto: [{ parte: di! }, ...resto.map((parte) => ({ parte }))], pliegues: i < SITUACIONES.length - 1 ? [RIESGO] : [] };
  }),
  preguntas: PREGUNTAS_TEMA.map((t) => ({
    nombre: t.nombre, titulo: `${t.nombre}.`, detalle: 'De la más fácil a la más honda. Con una basta.',
    abierto: [
      { parte: ['Preguntas', juntar(t.preguntas)] }, { parte: ['Para que vea cómo lo piensa', juntar(t.pensar)] },
      { parte: ['Si responde corto', t.seguir] },
    ],
    voz: true, pliegues: [RIESGO],
  })),
  preparar: [
    { nombre: 'Diez minutos antes', titulo: 'Diez minutos antes.', abierto: ANTES.map((x) => ({ parte: [x.titulo, x.texto] })), pliegues: [] },
    { nombre: 'Apenas termine', titulo: 'Apenas termine.', abierto: DESPUES.map((x) => ({ parte: [x.titulo, x.texto] })), pliegues: [] },
  ],
  lunes: TEMAS_LUNES.map((t) => ({
    nombre: t.nombre, enLista: t.requisito, titulo: t.idea,
    detalle: `${t.nombre}. ${total(t.guion)} minutos, palabra por palabra. ${t.requisito ?? 'Borrador, lo aprueba el equipo.'}`,
    abierto: momentos(t.guion), voz: true,
    pliegues: [{ titulo: 'Si alguien se quiebra', partes: SI_ALGUIEN_SE_QUIEBRA }],
  })),
  anuncio: PERFILES.map((p, i) => {
    const k = KITS_ANUNCIO[i]!;
    return {
      nombre: p.nombre, enLista: p.frase, titulo: p.anuncio[0]![1], detalle: `${p.nombre}. Borrador, lo aprueba el equipo.`,
      abierto: [],
      pliegues: [
        { titulo: 'El anuncio completo', partes: p.anuncio.slice(1) },
        { titulo: 'Más ganchos', partes: [['Para empezar distinto', juntar(k.ganchos)]] },
        { titulo: 'El video, palabra por palabra', partes: k.video.map((v): Parte => [v.segundos, `${v.voz}\n\nEn pantalla: ${v.pantalla}`]) },
        { titulo: 'El carrusel', partes: k.carrusel.map((t, n): Parte => [`Lámina ${n + 1}`, t]) },
        { titulo: 'El correo', partes: [['Asunto', k.correo.asunto], ['Texto', k.correo.cuerpo]] },
        { titulo: 'Si te contestan', partes: k.respuestas.map((r): Parte => [r.dice, r.responder]) },
        comoEs(p),
      ],
    };
  }),
};

/** Lo que se elige dentro de «Una mentoría». */
export const DE_MENTORIA: { uso: Uso; titulo: string; detalle: string }[] = [
  { uso: 'primera', titulo: 'La primera sesión', detalle: 'La hora completa con alguien nuevo' },
  { uso: 'semana', titulo: 'Semana a semana', detalle: 'Las diez: abrir, preguntar, ejercicio y tarea' },
  { uso: 'guion', titulo: 'Según la persona', detalle: 'La hora completa para cada tipo de cliente' },
  { uso: 'dificil', titulo: 'Un momento difícil', detalle: 'Llora, se enoja, no hizo la tarea…' },
  { uso: 'preguntas', titulo: 'Preguntas por tema', detalle: 'Dinero, familia, límites y nueve más' },
  { uso: 'preparar', titulo: 'Antes y después', detalle: 'Cómo llegar y qué dejar escrito' },
];

export const PREGUNTA_LISTA: Record<Uso, string> = {
  primera: 'La primera sesión.', guion: '¿Con quién hablas?', semana: '¿En qué semana va?', dificil: '¿Qué está pasando?',
  preguntas: '¿Sobre qué tema?', preparar: '¿Antes o después?', lunes: '¿Sobre qué tema?', anuncio: '¿Para quién?',
};

/** Todo en texto, para llevarlo a otra parte. */
export function textoDe(h: Hoja): string {
  const bloque = (p: Parte, nota?: string) => `${p[0]}\n\n${p[1]}${nota ? `\n\n[Para ti, no se lee: ${nota}]` : ''}`;
  return [
    h.detalle ? `${h.titulo}\n${h.detalle}` : h.titulo,
    ...h.abierto.map((a) => bloque(a.parte, a.nota)),
    ...h.pliegues.flatMap((g) => [g.titulo.toUpperCase(), ...g.partes.map((p) => bloque(p))]),
  ].join('\n\n\n');
}

const EN_BUSCAR: Record<Uso, [prefijo: string, claves: string]> = {
  primera: ['', 'mentoría guion nuevo cliente empezar'],
  guion: ['Guion: ', 'mentoría perfil sesión'],
  semana: ['Semana ', 'mentoría guía ejercicio'],
  dificil: ['', 'mentoría difícil qué digo decir situación no hizo'],
  preguntas: ['Preguntas: ', 'mentoría tema'],
  preparar: ['', 'mentoría preparar ficha mensaje después antes'],
  lunes: ['Lunes: ', 'guion clase mentalidad sesión'],
  anuncio: ['Anuncio: ', 'ads video carrusel correo objeciones'],
};
export const DESTINOS_FABRICA: Destino[] = (Object.keys(HOJAS) as Uso[]).flatMap((u) =>
  HOJAS[u].map((h, i) => ({ titulo: EN_BUSCAR[u][0] + h.nombre, claves: EN_BUSCAR[u][1], ruta: `/admin/fabrica?u=${u}&i=${i}` })));

/** Con las palabras que alguien escribiría en plena urgencia. */
export const DESTINO_RIESGO: Destino = {
  titulo: 'Si hay riesgo o violencia',
  claves: 'se quiere suicidar suicidarse suicidio suicida no quiere vivir seguir viviendo cortarse corta la lo golpea golpean pega pegan pegarle violento amenaza amenazan crisis emergencia urgente ayuda quiere morir morirse matarse quitarse la vida autolesión hacerse daño maltrato abuso golpes le pega peligro',
  ruta: `/admin/fabrica?u=dificil&i=${SITUACIONES.length - 1}`,
};
