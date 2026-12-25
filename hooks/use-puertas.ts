/** Mis puertas: se leen al entrar y al volver a la app. null = aún no se sabe (y entonces no se cierra nada). */
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useLifeFlow } from '@/hooks/use-lifeflow';
import { logSilentError } from '@/lib/observability';
import { fetchMisPuertas } from '@/lib/puertas';
import type { Puerta } from '@/lib/puertasLogic';

let guardadas: { de: string; puertas: Puerta[] } | null = null;

export function usePuertas(): { puertas: Puerta[] | null; falla: boolean; leer: () => Promise<void> } {
  const { userId } = useLifeFlow();
  const [r, setR] = useState(guardadas);
  const [falla, setFalla] = useState(false);
  const leer = useCallback(async () => {
    if (!userId) return;
    setFalla(false);
    try {
      guardadas = { de: userId, puertas: await fetchMisPuertas() };
      setR(guardadas);
    } catch (e) { logSilentError('puertas', e); setFalla(true); }
  }, [userId]);
  useEffect(() => {
    void leer();
    const s = AppState.addEventListener('change', (e) => { if (e === 'active') void leer(); });
    return () => s.remove();
  }, [leer]);
  return { puertas: r && r.de === userId ? r.puertas : null, falla, leer };
}
