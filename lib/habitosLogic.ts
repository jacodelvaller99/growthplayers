/** Días seguidos con el hábito hecho, contando hacia atrás. Si hoy falta, cuenta desde ayer. */
import { dayNumberOf } from '@/lib/utils';

export function rachaDeHabito(fechas: string[], hoy: string): number {
  const dias = new Set(fechas.map((f) => dayNumberOf(f.slice(0, 10))));
  const n = dayNumberOf(hoy);
  let d = dias.has(n) ? n : n - 1;
  let racha = 0;
  while (dias.has(d)) { racha++; d--; }
  return racha;
}