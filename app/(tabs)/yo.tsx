/** Yo — tu Norte primero; debajo, tus cuatro lugares. La cuenta vive en Ajustes. */
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ModeSwitch } from '@/components/ModeSwitch';
import { MyMentorCard } from '@/components/MyMentorCard';
import { Fila, Pantalla } from '@/components/pantalla';
import { spacing } from '@/constants/theme';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { usePuertas } from '@/hooks/use-puertas';
import { useSubscription } from '@/hooks/useSubscription';

export default function YoScreen() {
  const router = useRouter();
  const { state, protocolDay } = useLifeFlow();
  const subscription = useSubscription();
  const avalon = usePuertas().puertas?.find((p) => p.id === 'avalon');

  return (
    <Pantalla
      meta="YO"
      metaRight={`DÍA ${protocolDay} / 90`}
      title={`${(state.profile.name || 'Tú').split(' ')[0]}.`}
      sub={state.northStar.purpose?.trim() || state.profile.role || undefined}>
      {/* Solo lo pinta el equipo (ver ModeSwitch). */}
      <ModeSwitch current="client" style={styles.modo} />
      {subscription.tier === 'free' && (
        <Fila label="MI ACCESO" value="Canjear código" tone="warn" onPress={() => router.push('/pricing' as never)} />
      )}
      <Fila label="MI NORTE" value="Lo que quiero lograr" onPress={() => router.push('/(tabs)/norte' as never)} />
      <Fila label="MI MENTORÍA" value="Mi semana y mis acuerdos" onPress={() => router.push('/mentoria' as never)} />
      <Fila label="MI PROGRAMA" value="Módulos y lecciones" onPress={() => router.push('/(tabs)/programas' as never)} />
      <Fila label="MI BIENESTAR" value="Respirar, dormir, moverme" onPress={() => router.push('/bienestar' as never)} />
      {avalon && <Fila label="AVALON" value={avalon.abierta ? 'Tus tres victorias de hoy' : 'Pedir entrada'} onPress={() => router.push('/avalon' as never)} />}
      <Fila label="AJUSTES" value="Cuenta, avisos y privacidad" onPress={() => router.push('/perfil/ajustes' as never)} last />
      <View style={styles.mentor}><MyMentorCard /></View>
    </Pantalla>
  );
}

const styles = StyleSheet.create({
  modo: { marginBottom: spacing.lg },
  mentor: { marginTop: spacing.xl },
});
