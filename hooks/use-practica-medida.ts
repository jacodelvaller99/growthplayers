/**
 * Reloj para prácticas sin reproductor propio (grito, tapping, umbral).
 * Mide desde `start` y, pase lo que pase (terminar, volver atrás, cerrar), el
 * tiempo queda guardado: lo registra el store de bienestar.
 */
import { useCallback, useEffect } from 'react';

import { usePracticeClock } from '@/hooks/use-practice-clock';
import { useWellnessStore } from '@/store/wellnessStore';
import type { WellnessType } from '@/types/lifeflow';

export function usePracticaMedida(type: Exclude<WellnessType, 'asmr'>, sessionName: string) {
  const { elapsed, running, start: clockStart, stop: clockStop } = usePracticeClock();
  const seconds = Math.floor(elapsed);

  useEffect(() => {
    if (running) useWellnessStore.getState().setElapsed(seconds);
  }, [running, seconds]);

  const start = useCallback(() => {
    clockStart();
    useWellnessStore.getState().startSession({ type, sessionName, targetSeconds: 0 });
  }, [clockStart, type, sessionName]);

  const stop = useCallback((completed: boolean) => {
    useWellnessStore.getState().stopSession({ seconds: clockStop(), completed });
  }, [clockStop]);

  useSalirGuarda(sessionName);
  return { start, stop, running };
}

/** Al salir de la pantalla con la práctica andando, se cierra (y se guarda) lo hecho. */
export function useSalirGuarda(sessionName: string, alSalir?: () => void) {
  useEffect(() => () => {
    const { player, stopSession } = useWellnessStore.getState();
    if (player.type && player.sessionName === sessionName) { alSalir?.(); stopSession(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionName]);
}