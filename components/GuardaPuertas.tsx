/** Si el equipo cerró este espacio para la persona, lo dice encima de la pantalla. Los datos los cuida la base. */
import { usePathname, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { BotonOro, Pantalla } from '@/components/pantalla';
import { palette } from '@/constants/theme';
import { usePuertas } from '@/hooks/use-puertas';
import { cerradaEn } from '@/lib/puertasLogic';

export function GuardaPuertas() {
  const router = useRouter();
  const { puertas } = usePuertas();
  const cerrada = cerradaEn(usePathname(), puertas);
  if (!cerrada) return null;
  return (
    <View style={s.encima}>
      <Pantalla
        meta={cerrada.nombre.toUpperCase()}
        title="Este espacio está cerrado."
        sub="Tu mentor puede abrírtelo. Lo que ya guardaste sigue ahí."
        onBack={false}
        hero={<BotonOro label="VOLVER A HOY" onPress={() => router.replace('/(tabs)/comando' as never)} />}
      />
    </View>
  );
}

const s = StyleSheet.create({ encima: { ...StyleSheet.absoluteFillObject, backgroundColor: palette.black, zIndex: 20 } });
