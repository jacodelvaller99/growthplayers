/**
 * Mi tiempo — en qué se fueron los minutos de la semana. Puro.
 * Prácticas: su propio reloj (wellness_sessions). El resto: el tiempo por
 * pantalla que la app ya mide (user_events, `screen_leave`).
 */
export type SalidaPantalla = { screen: string | null; metadata: Record<string, unknown> | null; created_at: string };
export type PracticaMedida = { completedAt: string; durationSeconds: number };
export type MiTiempo = { semana: number; anterior: number; areas: { nombre: string; minutos: number }[] };

const DIA = 86_400_000;
/** Una pantalla olvidada abierta no es una hora de uso. */
const TOPE_MS = 30 * 60_000;

const AREAS: [RegExp, string | null][] = [
  // Estas ya las mide el reloj de la práctica: sumarlas aquí contaría doble.
  [/^\/(ritual|bienestar\/(meditacion|binaurales|respiracion|sueno|movimiento|grito|tapping))/, null],
  [/^\/admin/, null],
  [/^\/(lesson|module|programas)/, 'Lecciones'],
  [/^\/mentoria/, 'Mentoría'],
  [/^\/mentor/, 'Norman IA'],
  [/^\/checkin/, 'Check-in'],
  [/^\/bienestar\/diario/, 'Diario'],
  [/^\/(comunidad|bienestar\/comunidad)/, 'Comunidad'],
  [/^\/bienestar/, 'Cuerpo y hábitos'],
];

/** `null` = no se cuenta. */
export function areaDe(ruta: string | null): string | null {
  const r = `/${(ruta ?? '').replace(/^\//, '')}`;
  for (const [re, nombre] of AREAS) if (re.test(r)) return nombre;
  return 'Resto de la app';
}

export function miTiempo(salidas: SalidaPantalla[], practicas: PracticaMedida[], ahora: Date): MiTiempo {
  const areas = new Map<string, number>();
  let semana = 0, anterior = 0;
  const sumar = (nombre: string, cuando: string, ms: number) => {
    const hace = ahora.getTime() - Date.parse(cuando);
    if (!(ms > 0) || !(hace < 14 * DIA)) return;
    if (hace >= 7 * DIA) { anterior += ms; return; }
    semana += ms;
    areas.set(nombre, (areas.get(nombre) ?? 0) + ms);
  };
  for (const p of practicas) sumar('Prácticas', p.completedAt, p.durationSeconds * 1000);
  for (const s of salidas) {
    const area = areaDe(s.screen);
    if (area) sumar(area, s.created_at, Math.min(TOPE_MS, Number(s.metadata?.dwell_ms) || 0));
  }
  const min = (ms: number) => Math.round(ms / 60_000);
  return {
    semana: min(semana),
    anterior: min(anterior),
    areas: [...areas].map(([nombre, ms]) => ({ nombre, minutos: min(ms) }))
      .filter((a) => a.minutos > 0).sort((a, b) => b.minutos - a.minutos),
  };
}

/** 95 → «1 h 35 min». */
export const duracion = (min: number) =>
  min < 60 ? `${min}\u00A0min` : `${Math.floor(min / 60)}\u00A0h${min % 60 ? ` ${min % 60}\u00A0min` : ''}`;