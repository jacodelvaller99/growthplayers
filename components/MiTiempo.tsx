/** Mi tiempo — los minutos de estos 7 días y en qué se fueron (Progreso). */
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { Fila, Pliegue } from '@/components/pantalla';
import { Fonts, palette } from '@/constants/theme';
import { logSilentError } from '@/lib/observability';
import { intel } from '@/lib/supabase';
import { duracion, miTiempo, type SalidaPantalla } from '@/lib/tiempoLogic';
import type { WellnessSession } from '@/types/lifeflow';

export function MiTiempo({ userId, practicas }: { userId: string | null; practicas: WellnessSession[] }) {
  const [salidas, setSalidas] = useState<SalidaPantalla[]>([]);
  useEffect(() => {
    if (!userId) return;
    let vivo = true;
    (async () => {
      const { data, error } = await intel.events()
        .select('screen, metadata, created_at')
        .eq('user_id', userId)
        .eq('event_type', 'screen_leave')
        .gte('created_at', new Date(Date.now() - 14 * 86_400_000).toISOString())
        .order('created_at', { ascending: false })
        .limit(1000);
      if (error) throw error;
      if (vivo) setSalidas(data ?? []);
    })().catch((e) => logSilentError('miTiempo.leer', e));
    return () => { vivo = false; };
  }, [userId]);

  const t = useMemo(() => miTiempo(salidas, practicas, new Date()), [salidas, practicas]);
  return (
    <Pliegue label="MI TIEMPO" value={t.semana ? `${duracion(t.semana)} en 7 días` : 'Aún sin minutos esta semana'}>
      {t.areas.map((a) => <Fila key={a.nombre} label={a.nombre.toUpperCase()} value={duracion(a.minutos)} />)}
      <Text style={s.nota}>
        {t.anterior ? `Los 7 días anteriores: ${duracion(t.anterior)}.` : 'La próxima semana podrás comparar.'}
      </Text>
    </Pliegue>
  );
}

const s = StyleSheet.create({
  nota: { fontFamily: Fonts.sans, fontSize: 15, lineHeight: 22, color: palette.ash, paddingVertical: 16 },
});