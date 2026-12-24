/**
 * useCloser — ¿esta cuenta tiene el rango de closer? Usa la app como cualquier mentee y, en el admin, solo Ventas.
 * Decide qué se pinta; los datos los cuida la base (sales_closers + RLS). undefined = aún no se sabe.
 * Recuerda lo último confirmado para no parpadear; un fallo de red nunca lo cambia.
 */
import { useEffect, useState } from 'react';

import { useLifeFlow } from '@/hooks/use-lifeflow';
import { logSilentError } from '@/lib/observability';
import { supabase } from '@/lib/supabase';
import { readLocalSync, writeLocal } from '@/storage/local';

/** Lanza si no se pudo leer: «no es closer» y «no se sabe» son distintos. */
export async function leerCloser(userId: string): Promise<boolean> {
  const { data } = await (supabase as any).from('sales_closers')
    .select('activo').eq('user_id', userId).maybeSingle().throwOnError();
  const es = data?.activo === true;
  void writeLocal(`closer-${userId}`, { es }).catch(() => {});
  return es;
}

// El interruptor sale en varias pantallas a la vez: una sola lectura por cuenta mientras la app está abierta.
const lecturas = new Map<string, Promise<boolean>>();

export function useCloser(): boolean | undefined {
  const { userId } = useLifeFlow();
  const [r, setR] = useState<{ id: string; es: boolean } | null>(null);
  useEffect(() => {
    if (!userId) return;
    let vivo = true;
    if (!lecturas.has(userId)) lecturas.set(userId, leerCloser(userId));
    lecturas.get(userId)!.then((es) => { if (vivo) setR({ id: userId, es }); }, (e) => { lecturas.delete(userId); logSilentError('useCloser', e); });
    return () => { vivo = false; };
  }, [userId]);
  if (!userId) return false;
  return r?.id === userId ? r.es : readLocalSync<{ es: boolean }>(`closer-${userId}`)?.es;
}
