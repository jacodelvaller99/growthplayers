/**
 * ModeSwitch — "CLIENTE | MENTOR/ADMIN" en un toque, desde cualquier lado.
 *
 * Antes, un admin o mentor entraba a su panel por un botón al fondo de Perfil
 * y volvía por "Volver a la App" en el sidebar del admin: dos caminos
 * distintos, ninguno a la vista. Ahora es el mismo interruptor arriba en las
 * dos mitades de la app (patrón LifeFlow). Solo se pinta para staff; la
 * autorización real sigue en RLS + el guard de app/admin/_layout.tsx.
 */
import { useRouter } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

import { Fonts, palette } from '@/constants/theme';
import { useAdminRole } from '@/hooks/use-admin-role';
import { useCloser } from '@/hooks/use-closer';
import { useStaffRole } from '@/hooks/useIsAdmin';

export function ModeSwitch({ current, style }: { current: 'client' | 'staff'; style?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  const staff = useStaffRole();
  const vende = useCloser();
  // Dentro de /admin el portero ya confirmó el rol: ahí nunca se esconde.
  const gateRole = useAdminRole();
  const isAdmin = gateRole ? gateRole === 'admin' : staff.isAdmin;
  const isMentor = gateRole ? gateRole === 'mentor' : staff.isMentor;
  const isCloser = gateRole ? gateRole === 'closer' : !isAdmin && !isMentor && vende === true;
  if (!isAdmin && !isMentor && !isCloser) return null;

  const staffLabel = isAdmin ? 'ADMIN' : isCloser ? 'VENTAS' : 'MENTOR';
  const go = (to: 'client' | 'staff') => {
    if (to === current) return;
    if (Platform.OS !== 'web') Haptics.selectionAsync();
    if (to === 'client') router.replace('/(tabs)/comando' as never);
    else router.push((isCloser ? '/admin/tablero' : '/admin') as never);
  };

  return (
    <View style={[s.track, style]} accessibilityRole="tablist" accessibilityLabel="Cambiar de modo">
      {(['client', 'staff'] as const).map((m) => {
        const on = m === current;
        const label = m === 'client' ? 'CLIENTE' : staffLabel;
        return (
          <Pressable
            key={m}
            onPress={() => go(m)}
            hitSlop={{ top: 6, bottom: 6 }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={m === 'client' ? 'Modo cliente' : `Modo ${staffLabel.toLowerCase()}`}
            style={({ pressed }) => [s.seg, on && s.segOn, pressed && !on && s.segPressed]}>
            <Text style={[s.label, on && s.labelOn]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    padding: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.black,
  },
  seg: {
    minHeight: 32,
    paddingHorizontal: 14,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segOn: { backgroundColor: palette.gold },
  segPressed: { backgroundColor: palette.goldLight },
  label: { fontFamily: Fonts.display, fontWeight: '700', fontSize: 11, letterSpacing: 1.2, color: palette.ash },
  labelOn: { color: palette.ink },
});
