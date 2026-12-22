/**
 * Navegación en el computador: una barra arriba con las MISMAS cuatro
 * pestañas del teléfono y el buscador siempre a la vista. El tema se cambia
 * en Apariencia y la cuenta vive en Yo.
 */
import { usePathname, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View, type PressableStateCallbackType } from 'react-native';

import { useDecorStarColor } from '@/components/auth/AccessFrame';
import { Buscador } from '@/components/Buscador';
import { ModeSwitch } from '@/components/ModeSwitch';
import { PolarisLogo } from '@/components/PolarisLogo';
import { Fonts, palette } from '@/constants/theme';

// `also`: lo que se abre desde Yo marca YO.
const ITEMS: { label: string; route: string; match: string; also?: string[] }[] = [
  { label: 'HOY', route: '/(tabs)/comando', match: 'comando', also: ['checkin'] },
  { label: 'NORMAN', route: '/(tabs)/mentor', match: 'mentor' },
  { label: 'PROGRESO', route: '/(tabs)/progreso', match: 'progreso' },
  { label: 'YO', route: '/(tabs)/yo', match: 'yo', also: ['norte', 'programas', 'mentoria', 'bienestar', 'perfil', 'module', 'lesson', 'comunidad', 'navegar'] },
];

export function BarraSuperior() {
  const router = useRouter();
  const pathname = usePathname();
  const starColor = useDecorStarColor();
  // Por segmento, no por texto: '/mentoria' no debe activar 'mentor'.
  const segments = (pathname ?? '').split('/').filter(Boolean);

  return (
    <View style={s.barra} accessibilityRole="header">
      <Pressable onPress={() => router.push('/(tabs)/comando' as never)} accessibilityRole="link" accessibilityLabel="Polaris, ir a Hoy" style={s.marca}>
        <PolarisLogo variant="star" size={34} color={starColor} />
      </Pressable>
      <Buscador enBarra />
      <View style={s.nav} role="navigation" aria-label="Principal">
        {ITEMS.map((it) => {
          const on = [it.match, ...(it.also ?? [])].some((m) => segments.includes(m));
          return (
            <Pressable
              key={it.route}
              onPress={() => router.push(it.route as never)}
              accessibilityRole="link"
              accessibilityLabel={it.label}
              aria-current={on ? 'page' : undefined}
              style={({ hovered }: PressableStateCallbackType & { hovered?: boolean }) => [s.item, on && s.itemOn, !on && hovered && s.itemHover]}>
              <Text style={[s.texto, on && s.textoOn]}>{it.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <ModeSwitch current="client" />
    </View>
  );
}

const s = StyleSheet.create({
  // zIndex: la lista del buscador cae sobre el contenido.
  barra: {
    height: 76, flexDirection: 'row', alignItems: 'center', gap: 32, paddingHorizontal: 40, zIndex: 20,
    backgroundColor: palette.black, borderBottomWidth: 1, borderBottomColor: palette.line,
  },
  marca: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  nav: { marginLeft: 'auto', flexDirection: 'row', height: '100%', gap: 8 },
  item: { height: '100%', paddingHorizontal: 16, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent', borderTopWidth: 3, borderTopColor: 'transparent' },
  itemOn: { borderBottomColor: palette.gold },
  itemHover: { borderBottomColor: palette.lineHard },
  texto: { fontFamily: Fonts.display, fontWeight: '700', fontSize: 12, letterSpacing: 1, color: palette.ash },
  textoOn: { color: palette.ivory },
});
