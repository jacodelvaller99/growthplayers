/**
 * Cómo piensas — una pregunta al día y una apuesta para mañana.
 *
 * La pregunta hace mirar el propio pensamiento; la apuesta lo mide: la persona
 * predice su energía y al día siguiente la compara con lo que marcó. Puro: la
 * fecha entra por parámetro. Se guarda en journal_entries (ver lib/metacognicion).
 */
import { dayKeyOf, localDateKey } from '@/lib/utils';

/** Cuatro semanas sin repetir. Preguntas sobre CÓMO se pensó, nunca sobre rendir más. */
export const PREGUNTAS: readonly string[] = [
  '¿Qué diste por hecho hoy sin comprobarlo?',
  '¿Desde qué estado tomaste la decisión más importante del día?',
  '¿Qué pensamiento se repitió hoy? ¿Es un hecho o una interpretación?',
  '¿En qué momento respondiste en automático?',
  '¿Qué te contaste para no hacer algo?',
  '¿Qué sabías y preferiste no mirar?',
  '¿Qué opinión tuya cambió esta semana? ¿Qué la movió?',
  '¿Qué te molestó de alguien hoy, y qué dice eso de ti?',
  '¿Qué habrías decidido distinto con dos horas más de sueño?',
  '¿A qué le dedicaste más cabeza de la que merecía?',
  '¿Qué pregunta evitaste hacer?',
  '¿Dónde confundiste prisa con importancia?',
  '¿Qué parte de lo que te preocupa depende de ti?',
  'Si alguien que te quiere hubiera visto tu día, ¿qué habría notado?',
  '¿Qué señal te dio el cuerpo antes de que la entendieras?',
  '¿Qué dijiste que sí mientras pensabas que no?',
  '¿Qué esperabas que otra persona adivinara?',
  '¿De qué estás muy seguro? ¿Qué te haría cambiar de idea?',
  '¿Qué aprendiste hoy de algo que no salió?',
  '¿Qué historia sobre ti repetiste hoy? ¿Sigue siendo cierta?',
  '¿En qué momento estuviste presente de verdad?',
  '¿Qué decisión llevas aplazando? ¿Qué temes descubrir al tomarla?',
  '¿Qué trataste hoy como urgente? ¿Lo será en un mes?',
  '¿A quién escuchaste solo para responder?',
  '¿Qué salió bien hoy y contaste como suerte?',
  '¿Qué emoción decidió por ti hoy?',
  '¿Qué harías mañana si no tuvieras que demostrar nada?',
  '¿Qué entendiste de ti esta semana que antes no veías?',
];

/** Día corrido de una llave 'YYYY-MM-DD', sin que importe la zona horaria. */
const diaCorrido = (dia: string): number => {
  const [a, m, d] = dia.split('-').map(Number);
  return Math.floor(Date.UTC(a!, m! - 1, d!) / 86_400_000);
};

/** El día de la pregunta: antes de las 4 a. m. sigue siendo la noche anterior. */
export const diaDePregunta = (d: Date): string =>
  localDateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getHours() < 4 ? 1 : 0)));

export function sumarDias(dia: string, n: number): string {
  const [a, m, d] = dia.split('-').map(Number);
  return localDateKey(new Date(a!, m! - 1, d! + n));
}

/** Momento con el que se guarda una respuesta a la pregunta de `dia`, aunque el reloj ya haya pasado. */
export function momentoDe(dia: string, ahora: Date): string {
  if (diaDePregunta(ahora) === dia) return ahora.toISOString();
  const [a, m, d] = dia.split('-').map(Number);
  return new Date(a!, m! - 1, d!, 23, 59).toISOString();
}

export const preguntaDe = (dia: string): string => PREGUNTAS[diaCorrido(dia) % PREGUNTAS.length]!;

export type Apuesta = 'low' | 'medium' | 'high';
export const APUESTAS: { valor: Apuesta; label: string }[] = [
  { valor: 'low', label: 'POCA' },
  { valor: 'medium', label: 'NORMAL' },
  { valor: 'high', label: 'MUCHA' },
];

/** La energía del check-in (1 a 10) en los mismos tres escalones de la apuesta. */
export const nivelDe = (energia: number): Apuesta => (energia <= 4 ? 'low' : energia <= 7 ? 'medium' : 'high');

export interface Entrada {
  id: string;
  title: string | null;
  content: string;
  created_at: string;
  /** La apuesta y el día para el que se hizo. */
  energy_tag: Apuesta | null;
  linked_metric_date: string | null;
}
interface Lectura { date: string; energy: number }

const palabra: Record<Apuesta, string> = { low: 'poca energía', medium: 'energía normal', high: 'mucha energía' };
const lecturaDe = (dia: string, lecturas: Lectura[]) => lecturas.find((l) => dayKeyOf(l.date) === dia);

export const entradaDe = (dia: string, entradas: Entrada[]): Entrada | undefined =>
  entradas.find((e) => diaDePregunta(new Date(e.created_at)) === dia);

/** «Ayer creíste…, hoy marcaste…». Vacío si falta la apuesta o el check-in. */
export function compararHoy(dia: string, entradas: Entrada[], lecturas: Lectura[]): string {
  const apuesta = entradas.find((e) => e.linked_metric_date === dia)?.energy_tag;
  const real = lecturaDe(dia, lecturas);
  if (!apuesta || !real) return '';
  return nivelDe(real.energy) === apuesta
    ? `Creíste que hoy tendrías ${palabra[apuesta]}, y marcaste ${real.energy} de 10. Te leíste bien.`
    : `Creíste que hoy tendrías ${palabra[apuesta]}, y marcaste ${real.energy} de 10. ¿Qué no viste venir?`;
}

/** Cuántas apuestas coincidieron, de las que ya se pueden comprobar. */
export function aciertos(entradas: Entrada[], lecturas: Lectura[]): { bien: number; total: number } {
  const r = { bien: 0, total: 0 };
  for (const e of entradas) {
    const real = e.energy_tag && e.linked_metric_date ? lecturaDe(e.linked_metric_date, lecturas) : undefined;
    if (!real) continue;
    r.total += 1;
    if (nivelDe(real.energy) === e.energy_tag) r.bien += 1;
  }
  return r;
}

/** Hora del aviso en 12 h: 20 → «8:00 p. m.». */
export const horaEnTexto = (h: number): string => `${h % 12 || 12}:00 ${h < 12 ? 'a. m.' : 'p. m.'}`;
export const HORAS = [18, 19, 20, 21, 22] as const;
