/**
 * Progreso — tu estrella, día por día. Se toca un rayo (o se usan las flechas)
 * y se lee qué pasó ese día. El mes completo va doblado. Sin trofeos de
 * juguete: el premio es ver los días encendidos.
 */
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { TrackingCalendar, type TrackingData } from '@/components/admin/TrackingCalendar';
import { MiTiempo } from '@/components/MiTiempo';
import { BotonOro, Fila, Pantalla, Pliegue } from '@/components/pantalla';
import { EstrellaDias } from '@/components/viva';
import { Fonts, palette } from '@/constants/theme';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { armarEstrella, describirDia, fechaLarga } from '@/lib/estrellaLogic';
import { modulosNumerados, modulosTerminados } from '@/lib/modulosCuenta';
import { protocolSnapshot } from '@/lib/protocolSnapshot';
import { dayKeyOf } from '@/lib/utils';

export default function ProgresoScreen() {
  const router = useRouter();
  const { state, userId } = useLifeFlow();

  const wellness = useMemo(() => state.wellnessSessions ?? [], [state.wellnessSessions]);

  // Día y racha: la MISMA función que Hoy (lib/protocolSnapshot).
  const snap = useMemo(() => protocolSnapshot({
    protocolStartDate: state.protocolStartDate,
    checkIns: state.checkIns,
    completedLessons: (state.completedLessons ?? []).length,
    completedTasks: Object.keys(state.completedTasks ?? {}).length,
    now: new Date(),
  }), [state.protocolStartDate, state.checkIns, state.completedLessons, state.completedTasks]);

  const estrella = armarEstrella({ checkIns: state.checkIns, inicio: state.protocolStartDate, now: new Date() });
  // null = hoy: así, al pasar la medianoche, la selección sigue siendo «hoy».
  const [elegido, setElegido] = useState<number | null>(null);
  const sel = elegido ?? estrella.hoy;
  const dia = estrella.dias[sel];
  const mover = (d: number) => setElegido(Math.min(estrella.hoy, Math.max(0, sel + d)));

  // Computador: ← → recorren los días.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const tecla = (e: KeyboardEvent) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement | null)?.tagName ?? '')) return;
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (d) setElegido((v) => Math.min(estrella.hoy, Math.max(0, (v ?? estrella.hoy) + d)));
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [estrella.hoy]);

  // Las lecciones no guardan fecha en el estado local: el calendario del
  // cliente muestra check-ins, prácticas y Norman.
  const data: TrackingData = useMemo(() => ({
    checkins: state.checkIns.map((c) => ({ date: dayKeyOf(c.date), energy: c.energy, clarity: c.clarity, stress: c.stress, sleep: c.sleep })),
    lessons: [],
    practices: wellness.map((w) => ({ at: w.completedAt, seconds: w.durationSeconds })),
    norman: (state.mentorMessages ?? []).filter((m) => m.role === 'user').map((m) => ({ at: m.createdAt })),
    sessions: [],
    videos: [],
  }), [state.checkIns, wellness, state.mentorMessages]);

  const minutosDia = Math.round(
    wellness.filter((w) => dayKeyOf(w.completedAt) === dia.key).reduce((a, w) => a + w.durationSeconds, 0) / 60);
  const n = estrella.encendidos;
  const flecha = (d: 1 | -1, nombre: string, icono: 'chevron-left' | 'chevron-right', off: boolean) => (
    <Pressable
      onPress={() => mover(d)}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={nombre}
      accessibilityState={{ disabled: off }}
      style={({ pressed }) => [styles.flecha, off && styles.flechaOff, pressed && styles.flechaOn]}>
      <MaterialIcons name={icono} size={28} color={palette.ivory} />
    </Pressable>
  );

  return (
    <Pantalla
      meta="PROGRESO"
      metaRight={`DÍA ${snap.protocolDay} / 90`}
      title={`${n} ${n === 1 ? 'día encendido' : 'días encendidos'}`}
      cifra={{ n: String(n), label: n === 1 ? 'día\nencendido' : 'días\nencendidos' }}
      viva={<EstrellaDias estrella={estrella} sel={sel} onSel={setElegido} lado={undefined} />}
      hero={estrella.hoyEncendido ? undefined : <BotonOro label="ENCENDER MI DÍA" onPress={() => router.push('/checkin' as never)} />}>
      <View style={styles.dia}>
        {flecha(-1, 'Día anterior', 'chevron-left', sel === 0)}
        <View style={styles.diaTexto} accessibilityLiveRegion="polite">
          <Text style={styles.diaFecha}>{dia.esHoy ? 'Hoy' : fechaLarga(dia.key)}</Text>
          <Text style={styles.diaQue}>{describirDia(dia)}</Text>
          {minutosDia > 0 && <Text style={styles.diaQue}>{`${minutosDia}\u00A0min de práctica.`}</Text>}
        </View>
        {flecha(1, 'Día siguiente', 'chevron-right', sel === estrella.hoy)}
      </View>
      <Fila label="RACHA" value={snap.streakLabel.charAt(0).toUpperCase() + snap.streakLabel.slice(1)} />
      <Fila
        label="MÓDULOS"
        value={`${modulosTerminados(state.completedLessons ?? [])} de ${modulosNumerados().length} terminados`}
        onPress={() => router.push('/(tabs)/programas' as never)}
      />
      <MiTiempo userId={userId} practicas={wellness} />
      <Pliegue label="MI MES" value="Ver el calendario" last>
        <TrackingCalendar local={data} />
      </Pliegue>
    </Pantalla>
  );
}

const styles = StyleSheet.create({
  dia: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 24, minHeight: 104 },
  diaTexto: { flex: 1, alignItems: 'center', gap: 6 },
  diaFecha: { fontFamily: Fonts.displayRegular, fontWeight: '400', fontSize: 20, lineHeight: 26, color: palette.ivory, textAlign: 'center' },
  diaQue: { fontFamily: Fonts.sans, fontSize: 16, lineHeight: 24, color: palette.ash, textAlign: 'center', maxWidth: 420 },
  flecha: { width: 44, height: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  flechaOn: { backgroundColor: palette.charcoal },
  flechaOff: { opacity: 0.25 },
});
