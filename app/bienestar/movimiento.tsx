import { Fila, Pantalla, TarjetaOro } from '@/components/pantalla';
import { Camino } from '@/components/viva';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { PremiumCard, StatusPill } from '@/components/polaris';
import SafetyWarning from '@/components/SafetyWarning';
import { palette, radii, spacing, typography } from '@/constants/theme';
import { MOVEMENT_PRACTICES, type MovementPractice } from '@/data/movement';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { useSalirGuarda } from '@/hooks/use-practica-medida';
import { usePracticeClock } from '@/hooks/use-practice-clock';
import { fueCompleta } from '@/lib/practicaLogic';
import { phaseAt } from '@/lib/practiceClock';
import { useWellnessStore } from '@/store/wellnessStore';
import { analytics } from '@/lib/analytics';
import { BodyContextCard, PracticeClose } from './body-context';
import { Fuentes } from '@/components/Fuentes';

function haptic(type: 'light' | 'medium' | 'success') {
  if (Platform.OS === 'web') return;
  if (type === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else Haptics.impactAsync(type === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
}

const LEVEL_LABEL: Record<MovementPractice['level'], string> = {
  principiante: 'PRINCIPIANTE',
  intermedio:   'INTERMEDIO',
  avanzado:     'AVANZADO',
};

// ─── Player — mismo patrón de fases que meditacion.tsx, con una diferencia
// deliberada: aquí la última fase CIERRA la sesión. En meditación el texto
// cicla, y ahí está bien porque manda un reloj total que es quien termina; el
// movimiento no tiene ese reloj, así que si ciclara no acabaría nunca. ────────
function MovementPlayer({
  practice,
  onComplete,
  onExit,
}: {
  practice: MovementPractice;
  onComplete: (secs: number) => void;
  onExit: () => void;
}) {
  const { startSession: storeStart, stopSession: storeStop, setElapsed: storeElapsed } = useWellnessStore();
  const totalSeconds = practice.phases.reduce((acc, p) => acc + p.duration, 0);
  // Reloj por hora real (lib/practiceClock): no se atrasa con la pantalla bloqueada.
  const { elapsed, running, start: clockStart, stop: clockStop } = usePracticeClock();
  const [done, setDone] = useState(false);
  useSalirGuarda(practice.title);
  const durations = practice.phases.map((p) => p.duration);
  const ph = phaseAt(durations, elapsed);
  const phaseIdx = ph.index;
  const phaseRemaining = ph.left;

  const finish = useCallback(() => {
    const secs = clockStop();
    setDone(true);
    haptic('success');
    storeStop({ seconds: secs, completed: true });
    onComplete(secs);
  }, [onComplete, storeStop, clockStop]);

  const start = useCallback(() => {
    setDone(false);
    clockStart();
    haptic('medium');
    storeStart({ type: 'movement', sessionName: practice.title, targetSeconds: totalSeconds, metadata: { practiceId: practice.id, category: practice.category } });
  }, [practice, totalSeconds, storeStart, clockStart]);

  useEffect(() => {
    if (!running) return;
    storeElapsed(Math.floor(elapsed));
    if (ph.done) finish();
  }, [running, elapsed, ph.done, finish, storeElapsed]);

  const lastPhaseRef = useRef(0);
  useEffect(() => {
    if (running && phaseIdx !== lastPhaseRef.current) haptic('light');
    lastPhaseRef.current = phaseIdx;
  }, [phaseIdx, running]);

  const handleStop = useCallback(() => {
    // Parar antes también queda guardado, con el tiempo que hizo.
    storeStop({ seconds: clockStop() });
    setDone(false);
  }, [storeStop, clockStop]);

  const progress = (phaseIdx + (practice.phases[phaseIdx] ? 1 - phaseRemaining / practice.phases[phaseIdx].duration : 0)) / practice.phases.length;

  return (
    <View style={player.root}>
      <View style={player.header}>
        <Pressable onPress={() => { handleStop(); onExit(); }} style={player.backBtn} accessibilityRole="button" accessibilityLabel="Salir del movimiento">
          <MaterialIcons name="arrow-back" size={22} color={palette.ash} />
        </Pressable>
        <StatusPill label={LEVEL_LABEL[practice.level]} tone="gold" />
        <View style={{ width: 36 }} />
      </View>

      <Text style={player.title}>{practice.title}</Text>
      <Text style={player.desc}>{practice.description}</Text>

      <Camino p={done ? 1 : running ? progress : 0} lado={180} />
      <Text style={player.stepLabel}>
        {done ? 'COMPLETADO' : `PASO ${phaseIdx + 1} / ${practice.phases.length}`}
      </Text>

      {(running || done) && (
        <PremiumCard style={player.guideCard}>
          <Text style={player.guideText}>
            {done ? '✦ Movimiento completado ✦' : practice.phases[phaseIdx]?.text}
          </Text>
        </PremiumCard>
      )}

      {done && (
        <PracticeClose message="Movimiento cerrado. ¿Qué cambió en tu cuerpo? Regístralo — es el dato que importa." />
      )}

      <View style={player.controls}>
        {!running && !done && (
          <Pressable style={player.startBtn} onPress={start} accessibilityRole="button" accessibilityLabel="Iniciar movimiento">
            <MaterialIcons name="play-arrow" size={28} color={palette.ink} />
            <Text style={player.startBtnText}>INICIAR</Text>
          </Pressable>
        )}
        {running && (
          <Pressable style={player.stopBtn} onPress={handleStop} accessibilityRole="button" accessibilityLabel="Detener movimiento">
            <MaterialIcons name="stop" size={22} color={palette.ash} />
            <Text style={player.stopBtnText}>DETENER</Text>
          </Pressable>
        )}
        {done && (
          <Pressable style={player.startBtn} onPress={onExit} accessibilityRole="button" accessibilityLabel="Completado, volver">
            <MaterialIcons name="check" size={22} color={palette.ink} />
            <Text style={player.startBtnText}>VOLVER</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────
export default function MovimientoScreen() {
  const { state } = useLifeFlow();
  const [active, setActive] = useState<MovementPractice | null>(null);

  const completedIds = new Set(
    (state.wellnessSessions ?? [])
      .filter((s) => s.type === 'movement' && fueCompleta(s))
      .map((s) => s.metadata?.practiceId as string),
  );

  const handleComplete = useCallback(
    (practice: MovementPractice, secs: number) => {
      analytics.track('movement_complete', { practice: practice.title, secs });
      haptic('success');
    },
    [],
  );

  if (active) {
    return (
      <MovementPlayer
        practice={active}
        onComplete={(secs) => handleComplete(active, secs)}
        onExit={() => setActive(null)}
      />
    );
  }

  const minutos = (p: MovementPractice) => Math.max(1, Math.round(p.phases.reduce((a, x) => a + x.duration, 0) / 60));
  const abrir = (p: MovementPractice) => { haptic('light'); setActive(p); };
  // Propuesta: la primera que aún no ha hecho; si ya hizo todas, la primera.
  const propuesta = MOVEMENT_PRACTICES.find((p) => !completedIds.has(p.id)) ?? MOVEMENT_PRACTICES[0];
  const resto = MOVEMENT_PRACTICES.filter((p) => p.id !== propuesta.id);

  return (
    <Pantalla
      meta="BIENESTAR · CUERPO"
      title="Movimiento"
      sub="Secuencias cortas, paso a paso. Si algo duele, para."
      viva={<Camino p={0.4} />}
      hero={
        <TarjetaOro
          meta="PARA AHORA"
          metaRight={`${minutos(propuesta)} MIN`}
          title={propuesta.title}
          detail={propuesta.description}
          onPress={() => abrir(propuesta)}
        />
      }>
      {resto.map((p, i) => (
        <Fila
          key={p.id}
          label={p.title.toUpperCase()}
          value={`${minutos(p)}\u00A0min · ${LEVEL_LABEL[p.level].toLowerCase()}${completedIds.has(p.id) ? ' · hecha' : ''}`}
          onPress={() => abrir(p)}
          last={i === resto.length - 1}
        />
      ))}
      <View style={styles.aviso}>
        <SafetyWarning
          body="Estas prácticas son de bienestar general, no ejercicio terapéutico ni tratamiento médico. Si tienes una lesión, condición cardiovascular o dolor, consulta a un profesional antes de practicar. Detente si sientes mareo, dolor o falta de aire."
        />
      </View>
      <BodyContextCard />
      <Fuentes topics={['movimiento']} />
    </Pantalla>
  );
}

const styles = StyleSheet.create({
  aviso: { marginTop: spacing.xl },
});

const player = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.black, paddingHorizontal: spacing.xl, alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', paddingTop: 56, marginBottom: spacing.lg },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { ...typography.title, color: palette.ivory, fontSize: 22, textAlign: 'center', marginBottom: spacing.sm },
  desc: { ...typography.body, color: palette.smoke, textAlign: 'center', marginBottom: spacing.xl },
  stepLabel: { ...typography.label, color: palette.smoke, marginTop: spacing.sm, letterSpacing: 1.5 },
  guideCard: { width: '100%', alignItems: 'center', paddingVertical: spacing.xl, marginVertical: spacing.lg },
  guideText: { ...typography.body, textAlign: 'center', fontSize: 16, lineHeight: 25, color: palette.ivory },
  controls: { marginTop: spacing.xl, alignItems: 'center', gap: spacing.md },
  startBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: palette.gold, paddingHorizontal: spacing.xxxl, paddingVertical: spacing.lg, borderRadius: radii.sm },
  startBtnText: { ...typography.label, color: palette.ink, fontSize: 14, fontWeight: '700' },
  stopBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderColor: palette.smoke, borderWidth: 1, paddingHorizontal: spacing.xl, paddingVertical: spacing.md, borderRadius: radii.sm },
  stopBtnText: { ...typography.label, color: palette.smoke, fontSize: 12 },
});
