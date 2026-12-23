/** Ayuno — puro. La fila completa viaja siempre junta: reintentarla no duplica nada. */
export type AyunoFila = {
  id: string;
  user_id: string;
  type: string;
  target_hours: number;
  started_at: string;
  ended_at: string | null;
  completed: boolean;
  actual_hours: number | null;
  breaking_food: string | null;
};

export function cerrarAyuno(f: AyunoFila, ahora: Date, comida: string): AyunoFila {
  const horas = (ahora.getTime() - Date.parse(f.started_at)) / 3_600_000;
  return {
    ...f,
    ended_at: ahora.toISOString(),
    completed: horas >= f.target_hours,
    actual_hours: Math.round(horas * 10) / 10,
    breaking_food: comida.trim() || null,
  };
}

/**
 * Qué ayuno sigue en curso al volver a la pantalla. La copia del dispositivo
 * vale mientras la nube no diga que ese mismo ayuno ya terminó.
 */
export function ayunoEnCurso(local: AyunoFila | null, nube: AyunoFila[] | null, userId: string): AyunoFila | null {
  const propio = local?.user_id === userId && !local.ended_at ? local : null;
  if (propio) return nube?.some((f) => f.id === propio.id && f.ended_at) ? null : propio;
  return nube?.find((f) => !f.ended_at) ?? null;
}