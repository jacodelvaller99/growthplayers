/**
 * RegistroPracticas — el único que guarda prácticas. Vive en la raíz: escucha
 * al store de bienestar y guarda cada práctica al terminar, por donde sea que
 * termine. Cada 10 s deja una copia en el dispositivo; si la app se cierra a la
 * mitad, al volver se guarda lo que alcanzó a hacer.
 */
import { useEffect, useRef } from 'react';

import { useLifeFlow } from '@/hooks/use-lifeflow';
import { logSilentError } from '@/lib/observability';
import { practicaDe, type PracticaEnCurso } from '@/lib/practicaLogic';
import { alTerminarPractica, useWellnessStore } from '@/store/wellnessStore';
import { readLocal, removeLocal, writeLocal } from '@/storage/local';

const CLAVE = 'practica:enCurso';
const CADA = 10;
type Copia = { uid: string | null; en: number; practica: PracticaEnCurso };

export function RegistroPracticas() {
  const { saveWellnessSession, userId, isLoaded } = useLifeFlow();
  const guardar = useRef(saveWellnessSession);
  const uid = useRef(userId);
  useEffect(() => { guardar.current = saveWellnessSession; uid.current = userId; });

  useEffect(() => {
    const quitar = alTerminarPractica((p, fin) => {
      removeLocal(CLAVE).catch((e) => logSilentError('practica.limpiar', e));
      const fila = practicaDe(p, Date.now(), fin);
      if (fila) guardar.current(fila).catch((e) => logSilentError('practica.guardar', e));
    });
    let ultima = '';
    const soltar = useWellnessStore.subscribe(({ player: p }) => {
      const paso = Math.floor(p.elapsedSeconds / CADA);
      const marca = `${p.startedAt}:${paso}`;
      if (!p.type || paso === 0 || marca === ultima) return;
      ultima = marca;
      const { type, sessionName, elapsedSeconds, targetSeconds, startedAt, metadata } = p;
      const copia: Copia = { uid: uid.current, en: Date.now(), practica: { type, sessionName, elapsedSeconds, targetSeconds, startedAt, metadata } };
      writeLocal(CLAVE, copia).catch((e) => logSilentError('practica.copia', e));
    });
    return () => { quitar(); soltar(); };
  }, []);

  // Lo que quedó a medias la vez pasada.
  useEffect(() => {
    if (!isLoaded || !userId) return;
    (async () => {
      const copia = await readLocal<Copia>(CLAVE);
      if (!copia || copia.uid !== userId) return;
      if (useWellnessStore.getState().player.startedAt === copia.practica.startedAt) return; // sigue andando
      await removeLocal(CLAVE);
      const fila = practicaDe(copia.practica, copia.en, { completed: false });
      if (fila) await guardar.current(fila);
    })().catch((e) => logSilentError('practica.recuperar', e));
  }, [isLoaded, userId]);

  return null;
}