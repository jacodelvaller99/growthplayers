/**
 * Registro de prácticas — puro. Toda práctica con reloj pasa por el store de
 * bienestar (store/wellnessStore) y se guarda al terminar, también si la
 * persona paró a la mitad: el tiempo que hizo es suyo.
 */
import type { WellnessSession, WellnessType } from '@/types/lifeflow';

export type PracticaEnCurso = {
  type: WellnessType | null;
  sessionName: string;
  elapsedSeconds: number;
  targetSeconds: number;
  startedAt: number;
  metadata?: Record<string, unknown>;
};

export type FinDePractica = {
  /** Segundos exactos del reloj; si falta, los últimos que vio el store. */
  seconds?: number;
  /** La hizo entera. Si falta, se compara con la meta. */
  completed?: boolean;
  metadata?: Record<string, unknown>;
};

/** Menos que esto es abrir y cerrar, no practicar. */
export const MINIMO_SEGUNDOS = 10;

/** La fila que se guarda, o `null` si no hubo práctica. El id sale del inicio: guardar dos veces no duplica. */
export function practicaDe(p: PracticaEnCurso, terminadaEn: number, fin: FinDePractica = {}): WellnessSession | null {
  const secs = Math.round(fin.seconds ?? p.elapsedSeconds);
  if (!p.type || secs < MINIMO_SEGUNDOS) return null;
  return {
    id: `ws-${p.startedAt}`,
    type: p.type,
    sessionName: p.sessionName,
    durationSeconds: secs,
    completedAt: new Date(terminadaEn).toISOString(),
    metadata: {
      ...p.metadata,
      ...fin.metadata,
      completed: fin.completed ?? (p.targetSeconds > 0 && secs >= p.targetSeconds - 2),
    },
  };
}

/** Las filas viejas no traen la marca y solo se guardaban al terminar: cuentan como enteras. */
export const fueCompleta = (s: Pick<WellnessSession, 'metadata'>) => s.metadata?.completed !== false;

/** La respiración con la que se abre la app: suma tiempo, pero no reemplaza la práctica del día. */
export const RESPIRACION_ENTRADA = 'Respiración de entrada';

/** ¿Vale como «hoy practiqué»? Entera, o al menos un minuto. */
export const cuentaHoy = (s: Pick<WellnessSession, 'metadata' | 'durationSeconds' | 'sessionName'>) =>
  s.sessionName !== RESPIRACION_ENTRADA && (fueCompleta(s) || s.durationSeconds >= 60);

/**
 * Lo que trajo la nube + lo que este dispositivo todavía no pudo subir.
 * Sin esto, abrir la app con una práctica en la cola la borraba de la pantalla.
 */
export function unirPracticas(nube: WellnessSession[], local: WellnessSession[], ahora: number): WellnessSession[] {
  const ids = new Set(nube.map((s) => s.id));
  const horas = new Set(nube.map((s) => Date.parse(s.completedAt)));
  const pendientes = local.filter((s) =>
    s.id.startsWith('ws-') && !ids.has(s.id) && !horas.has(Date.parse(s.completedAt))
    && ahora - Date.parse(s.completedAt) < 30 * 86_400_000);
  return [...pendientes, ...nube].sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt));
}