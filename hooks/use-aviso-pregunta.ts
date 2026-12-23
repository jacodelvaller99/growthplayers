/**
 * Mantiene agendada la pregunta del día en el teléfono: las próximas dos
 * semanas, renovadas cada vez que se abre la app. Quien deja de abrirla deja de
 * recibirla: no se persigue a nadie. En la web no hace nada.
 */
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { useLifeFlow } from '@/hooks/use-lifeflow';
import { leerAviso, ultimaRespondida } from '@/lib/metacognicion';
import { logSilentError } from '@/lib/observability';

async function renovar(userId: string | null): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const N = await import('@/services/notifications');
  const aviso = await leerAviso();
  if (!userId || !aviso.on || !(await N.permisoConcedido())) { await N.cancelarPreguntas(); return false; }
  await N.programarPreguntas(aviso.hora, await ultimaRespondida(userId));
  return true;
}

/** En fila: encender y apagar rápido deja siempre lo último que se eligió. Dice si quedó agendada. */
let cola: Promise<unknown> = Promise.resolve();
export function renovarAviso(userId: string | null): Promise<boolean> {
  const turno = cola.then(() => renovar(userId));
  cola = turno.catch(() => {});
  return turno;
}

export function useAvisoPregunta() {
  const { userId, isLoaded } = useLifeFlow();
  useEffect(() => {
    if (Platform.OS === 'web' || !isLoaded) return;
    const ir = () => { renovarAviso(userId).catch((e) => logSilentError('avisos.pregunta', e)); };
    ir();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') ir(); });
    return () => sub.remove();
  }, [userId, isLoaded]);
}
