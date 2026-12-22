/**
 * Tu estrella: 90 rayos, uno por día. Un rayo se enciende con el check-in de
 * ese día. Pura: `now` entra por parámetro.
 *
 * Pasados los 90 días la ventana se corre: siempre se ven los últimos 90.
 */
import { dayKeyOf, dayNumberOf, localDateKey } from '@/lib/utils';

export const RAYOS = 90;
const DIA_MS = 86_400_000;

type Lectura = { date: string; energy: number; clarity: number; stress: number; sleep: number };

export type DiaEstrella = {
  key: string;
  /** 1..90 dentro de la ventana. */
  n: number;
  estado: 'encendido' | 'apagado' | 'futuro';
  esHoy: boolean;
  lectura: Lectura | null;
};

export type Estrella = {
  dias: DiaEstrella[];
  /** Posición de hoy en `dias`. */
  hoy: number;
  encendidos: number;
  hoyEncendido: boolean;
};

const claveDe = (num: number) => new Date(num * DIA_MS).toISOString().slice(0, 10);

export function armarEstrella(input: { checkIns: Lectura[]; inicio: string; now: Date }): Estrella {
  const hoyNum = dayNumberOf(localDateKey(input.now));
  const inicioReal = Number.isNaN(new Date(input.inicio).getTime()) ? hoyNum : dayNumberOf(input.inicio);
  const inicio = Math.min(hoyNum, Math.max(inicioReal, hoyNum - (RAYOS - 1)));

  // Si un día tiene dos lecturas gana la primera de la lista (la más reciente).
  const porDia = new Map<string, Lectura>();
  for (const c of input.checkIns) {
    const k = dayKeyOf(c.date);
    if (!porDia.has(k)) porDia.set(k, c);
  }

  const dias: DiaEstrella[] = Array.from({ length: RAYOS }, (_, i) => {
    const num = inicio + i;
    const key = claveDe(num);
    const lectura = num <= hoyNum ? porDia.get(key) ?? null : null;
    return {
      key,
      n: i + 1,
      estado: lectura ? 'encendido' : num > hoyNum ? 'futuro' : 'apagado',
      esHoy: num === hoyNum,
      lectura,
    };
  });
  const hoy = hoyNum - inicio;
  return {
    dias,
    hoy,
    encendidos: dias.filter((d) => d.estado === 'encendido').length,
    hoyEncendido: dias[hoy].estado === 'encendido',
  };
}

/** Cuánto ha crecido la estrella del centro: 0.5 al empezar, 0.72 con los 90 días. */
export function escalaEstrella(e: Pick<Estrella, 'encendidos' | 'hoyEncendido'>): number {
  return 0.5 + 0.16 * Math.min(1, e.encendidos / RAYOS) + (e.hoyEncendido ? 0.06 : 0);
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

export function fechaLarga(key: string): string {
  const d = new Date(`${key}T12:00:00Z`);
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
}

/** Las mismas palabras que la persona tocó en el check-in (se guarda respuesta × 2). */
const PALABRAS = {
  energy: ['sin energía', 'poca energía', 'energía normal', 'buena energía', 'mucha energía'],
  sleep: ['dormiste muy mal', 'dormiste mal', 'dormiste normal', 'dormiste bien', 'dormiste muy bien'],
  stress: ['nada de presión', 'poca presión', 'presión normal', 'presión alta', 'presión al límite'],
} as const;
const palabra = (campo: keyof typeof PALABRAS, v: number) =>
  PALABRAS[campo][Math.min(5, Math.max(1, Math.round(v / 2))) - 1];

/** Qué pasó ese día, dicho sin culpa. */
export function describirDia(d: DiaEstrella): string {
  if (d.lectura) {
    const t = `${palabra('energy', d.lectura.energy)}, ${palabra('sleep', d.lectura.sleep)}, ${palabra('stress', d.lectura.stress)}.`;
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  if (d.estado === 'futuro') return 'Este día todavía no llega.';
  if (d.esHoy) return 'Todavía no lo has encendido.';
  return 'No viniste, y no pasa nada. La estrella sigue donde estaba.';
}
