/**
 * Gramática de pantalla del rediseño (canvas "Polaris — rediseño de la app").
 *
 * Cada pantalla dice lo mismo en el mismo orden: dónde estás (meta), qué
 * importa ahora (titular + una frase), UNA acción grande (TarjetaOro) y, a lo
 * sumo, unas filas para lo demás. Sin tarjetas apiladas, sin etiquetas sobre
 * cada bloque. Los colores salen de `palette` (cambian solos en claro/oscuro).
 */
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useSegments } from 'expo-router';

import { Aparece } from '@/components/Aparece';
import { PolarisLogo } from '@/components/PolarisLogo';
import { Fonts, palette, spacing } from '@/constants/theme';
import { useBreakpoint } from '@/hooks/use-breakpoint';

type PantallaProps = {
  meta: string;
  metaRight?: string;
  title: string;
  sub?: string;
  /** La acción principal. En escritorio va a la derecha del titular. */
  hero?: ReactNode;
  /** La cosa viva de la pantalla (components/viva). En el computador, a la derecha. */
  viva?: ReactNode;
  children?: ReactNode;
  /** Algo pequeño bajo todo (p.ej. el interruptor del staff). */
  footer?: ReactNode;
  /**
   * Flecha de volver. Por defecto aparece sola en toda pantalla que NO es una
   * de las 4 pestañas (Hoy, Norman, Progreso, Yo); `false` la oculta.
   */
  onBack?: (() => void) | false;
  /** Cifra gigante en vez de titular (canvas: «19 días seguidos»). `title` queda como nombre accesible. */
  cifra?: { n: string; label: string };
  /** Tirar hacia abajo vuelve a leer. */
  onRefresh?: () => void;
};

// Los tests de pantalla mockean expo-router a medias: si falta un hook, no hay flecha.
const useRouterSeguro: () => ReturnType<typeof useRouter> | null =
  typeof useRouter === 'function' ? useRouter : () => null;
const useSegmentsSeguro: () => string[] =
  typeof useSegments === 'function' ? (useSegments as () => string[]) : () => [];

/** Dentro de media columna, la tarjeta usa los tamaños del teléfono. */
const EnColumna = createContext(false);

/** Alto del botón flotante de Norman (48) + su margen (16) + aire (32). */
const FAB_CLEARANCE = 96;

export function Pantalla({ meta, metaRight, title, sub, hero, viva, children, footer, onBack, cifra, onRefresh }: PantallaProps) {
  const insets = useSafeAreaInsets();
  const { isDesktop } = useBreakpoint();
  const router = useRouterSeguro();
  const segments = useSegmentsSeguro() as string[];
  const esPestana = segments[0] === '(tabs)' && ['comando', 'mentor', 'progreso', 'yo'].includes(segments[1] ?? '');
  // Sin historial (enlace directo, PWA recién abierta) `back()` no hace nada:
  // se cae al lugar natural de donde se viene.
  const volverPorDefecto = () => {
    if (!router) return;
    if (router.canGoBack?.()) router.back();
    else router.replace((segments[0] === 'bienestar' && segments.length > 1 ? '/bienestar' : '/(tabs)/yo') as never);
  };
  const back = onBack === false ? null : onBack ?? (esPestana || !router ? null : volverPorDefecto);
  // Escala de la landing (polarisgrowthinstitute.vercel.app): titulares
  // enormes. GrandisExtended es ancha: una palabra larga baja un escalón para
  // no partirse (Suplementos, Respiración).
  const longest = Math.max(...title.split(/\s+/).map((w) => w.length));
  const dos = isDesktop && !!viva;
  const size = dos ? (longest > 9 ? 52 : 72) : isDesktop ? (longest > 12 ? 64 : 88) : (longest > 10 ? 34 : longest > 8 ? 38 : 48);

  const head = (
    <View style={isDesktop && !dos ? s.headDeskFull : undefined}>
      {cifra ? (
        <View style={s.cifraRow} accessible accessibilityRole="header" accessibilityLabel={title.split('\n').join(' ')}>
          <Text style={[s.cifra, isDesktop && s.cifraDesk, dos && s.cifraDos]}>{cifra.n}</Text>
          <Text style={[s.cifraLabel, isDesktop && s.cifraLabelDesk]}>{cifra.label}</Text>
        </View>
      ) : (
        <Text accessibilityRole="header" style={[s.title, { fontSize: size, lineHeight: Math.round(size * 1.04) }]}>
          {title}
        </Text>
      )}
      {!!sub && <Text style={[s.sub, isDesktop && s.subDesk]}>{sub}</Text>}
    </View>
  );

  return (
    <ScrollView
      style={s.root}
      contentContainerStyle={[
        s.content,
        isDesktop
          ? s.contentDesk
          : { paddingTop: insets.top + 24, paddingBottom: insets.bottom + FAB_CLEARANCE },
      ]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      refreshControl={onRefresh ? <RefreshControl refreshing={false} onRefresh={onRefresh} tintColor={palette.goldText} /> : undefined}
      showsVerticalScrollIndicator={false}>
      <Aparece style={s.inner}>
        {!!back && (
          <Pressable
            onPress={back}
            accessibilityRole="button"
            accessibilityLabel="Volver"
            hitSlop={8}
            style={s.back}>
            <MaterialIcons name="arrow-back" size={22} color={palette.ivory} />
          </Pressable>
        )}
        <View style={s.metaRow}>
          <Text style={s.meta}>{meta}</Text>
          {!!metaRight && <Text style={s.meta}>{metaRight}</Text>}
        </View>

        {dos ? (
          <View style={s.dos}>
            <View style={s.dosTexto}>
              {head}
              {!!hero && <EnColumna.Provider value><View style={s.heroMob}>{hero}</View></EnColumna.Provider>}
            </View>
            <View style={s.dosViva}>{viva}</View>
          </View>
        ) : isDesktop ? (
          <>
            {head}
            {/* Como la banda amarilla de la landing: a todo el ancho. */}
            {!!hero && <View style={s.heroDesk}>{hero}</View>}
          </>
        ) : (
          <>
            {head}
            {!!viva && <View style={s.viva}>{viva}</View>}
            {!!hero && <View style={s.heroMob}>{hero}</View>}
          </>
        )}

        {!!children && <View style={[s.rows, isDesktop && s.rowsDesk, dos && s.rowsDos]}>{children}</View>}
        {!!footer && <View style={s.footer}>{footer}</View>}
      </Aparece>
    </ScrollView>
  );
}

/** La única acción grande de la pantalla: bloque amarillo plano con la estrella. */
export function TarjetaOro({
  meta, metaRight, title, detail, onPress, accessibilityLabel,
}: {
  meta: string;
  metaRight?: string;
  title: string;
  detail?: string;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const enColumna = useContext(EnColumna);
  const isDesktop = useBreakpoint().isDesktop && !enColumna;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title.replace(/\n/g, ' ')}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        s.oro,
        isDesktop && s.oroDesk,
        (pressed || hovered) && s.oroPressed,
      ]}>
      <View style={s.oroMeta}>
        <Text style={s.oroMetaText}>{meta}</Text>
        {!!metaRight && <Text style={s.oroMetaText}>{metaRight}</Text>}
      </View>
      <View style={s.oroBottom}>
        <View style={s.oroText}>
          <Text style={[s.oroTitle, isDesktop && s.oroTitleDesk]}>{title}</Text>
          {!!detail && <Text style={s.oroDetail} numberOfLines={3}>{detail}</Text>}
        </View>
        <PolarisLogo size={isDesktop ? 88 : 56} color={palette.ink} />
      </View>
    </Pressable>
  );
}

/** La acción principal cuando la pantalla ya tiene su figura: un botón, no una tarjeta. */
export function BotonOro({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        s.boton, (pressed || hovered) && s.oroPressed, disabled && s.botonOff,
      ]}>
      <Text style={s.botonTexto}>{label}</Text>
    </Pressable>
  );
}

/** Lo que no se decide hoy, doblado en una fila. */
export function Pliegue({ label, value, children, abierto: inicial = false, last }: {
  label: string; value?: string; children: ReactNode; abierto?: boolean; last?: boolean;
}) {
  const [abierto, setAbierto] = useState(inicial);
  return (
    <View style={last && s.filaLast}>
      <Pressable
        onPress={() => setAbierto((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: abierto }}
        accessibilityLabel={value ? `${label}: ${value}` : label}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [s.fila, (pressed || hovered) && s.filaPressed]}>
        <Text style={s.filaLabel}>{label}</Text>
        <View style={s.filaRight}>
          {!!value && <Text style={s.filaValue} numberOfLines={2}>{value}</Text>}
          <MaterialIcons name={abierto ? 'expand-less' : 'expand-more'} size={20} color={palette.smoke} />
        </View>
      </Pressable>
      {abierto && <View style={s.pliegue}>{children}</View>}
    </View>
  );
}

/** Fila etiqueta → valor, separada por líneas. Con `onPress` se vuelve un enlace. */
export function Fila({
  label, value, onPress, tone, last,
}: {
  label: string;
  value: string;
  onPress?: () => void;
  /** `warn`: algo pide atención (en el color de acento). */
  tone?: 'warn';
  last?: boolean;
}) {
  const body = (
    <>
      <Text style={s.filaLabel}>{label}</Text>
      <View style={s.filaRight}>
        <Text style={[s.filaValue, tone === 'warn' && s.filaWarn]} numberOfLines={2}>{value}</Text>
        {!!onPress && <MaterialIcons name="arrow-forward" size={18} color={palette.smoke} />}
      </View>
    </>
  );
  const style = [s.fila, last && s.filaLast];
  if (!onPress) return <View style={style}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={`${label}: ${value}`}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        ...style,
        (pressed || hovered) && s.filaPressed,
      ]}>
      {body}
    </Pressable>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.black },
  content: { flexGrow: 1, paddingHorizontal: spacing.lg },
  contentDesk: { paddingHorizontal: 72, paddingTop: 48, paddingBottom: FAB_CLEARANCE },
  inner: { width: '100%', maxWidth: 1128, alignSelf: 'center' },

  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 24, gap: spacing.md },
  // Como el canvas: la línea de arriba (dónde estás) en el color de acento.
  meta: { fontFamily: Fonts.display, fontWeight: '700', fontSize: 11, letterSpacing: 1, color: palette.goldText },
  back: { width: 44, height: 44, marginLeft: -10, marginBottom: 8, alignItems: 'center', justifyContent: 'center' },

  title: { marginTop: 40, fontFamily: Fonts.displayRegular, fontWeight: '400', color: palette.ivory, letterSpacing: -1 },
  cifraRow: { marginTop: 32, flexDirection: 'row', alignItems: 'flex-end', gap: 14 },
  cifra: { fontFamily: Fonts.displayRegular, fontWeight: '400', fontSize: 120, lineHeight: 112, letterSpacing: -4, color: palette.ivory, fontVariant: ['tabular-nums'] },
  cifraDesk: { fontSize: 180, lineHeight: 166 },
  cifraLabel: { fontFamily: Fonts.sans, fontSize: 17, lineHeight: 23, color: palette.ash, paddingBottom: 10 },
  cifraLabelDesk: { fontSize: 21, lineHeight: 28, paddingBottom: 16 },
  sub: { marginTop: 20, fontFamily: Fonts.sans, fontSize: 18, lineHeight: 27, color: palette.ash, maxWidth: 560 },
  subDesk: { fontSize: 21, lineHeight: 32, maxWidth: 640 },

  headDeskFull: { flex: 1 },
  dos: { flexDirection: 'row', alignItems: 'center', gap: 72 },
  dosTexto: { flex: 1.15 },
  dosViva: { flex: 1, alignItems: 'center', paddingTop: 24 },
  viva: { marginTop: 28, alignItems: 'center' },
  cifraDos: { fontSize: 144, lineHeight: 134 },
  rowsDos: { marginTop: 56 },
  boton: { minHeight: 56, borderRadius: 8, backgroundColor: palette.gold, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 12 },
  botonOff: { opacity: 0.35 },
  botonTexto: { fontFamily: Fonts.display, fontWeight: '700', fontSize: 14, letterSpacing: 1, color: palette.ink, textAlign: 'center' },
  pliegue: { paddingBottom: 24 },
  heroDesk: { marginTop: 56 },
  heroMob: { marginTop: 32 },

  rows: { marginTop: 32 },
  rowsDesk: { marginTop: 72 },
  footer: { marginTop: 32 },

  oro: {
    minHeight: 220, borderRadius: 8, backgroundColor: palette.gold, padding: 24,
    justifyContent: 'space-between', gap: 24,
  },
  oroDesk: { minHeight: 280, paddingHorizontal: 56, paddingVertical: 48 },
  oroPressed: { opacity: 0.92 },
  oroMeta: { flexDirection: 'row', justifyContent: 'space-between' },
  oroMetaText: { fontFamily: Fonts.display, fontWeight: '700', fontSize: 11, letterSpacing: 1, color: palette.ink },
  oroBottom: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 },
  oroText: { flex: 1, gap: 8 },
  oroTitle: { fontFamily: Fonts.displayRegular, fontWeight: '400', fontSize: 34, lineHeight: 37, letterSpacing: -0.5, color: palette.ink },
  oroTitleDesk: { fontSize: 56, lineHeight: 60, letterSpacing: -1 },
  oroDetail: { fontFamily: Fonts.sans, fontSize: 16, lineHeight: 23, color: palette.ink, maxWidth: 560 },

  fila: {
    minHeight: 56, paddingVertical: 16, borderTopWidth: 1, borderTopColor: palette.line,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 16,
  },
  filaLast: { borderBottomWidth: 1, borderBottomColor: palette.line },
  filaPressed: { opacity: 0.7 },
  filaLabel: { fontFamily: Fonts.display, fontWeight: '700', fontSize: 11, letterSpacing: 1, color: palette.smoke },
  filaRight: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  filaValue: { fontFamily: Fonts.sans, fontSize: 16, lineHeight: 22, color: palette.ivory, textAlign: 'right', flexShrink: 1 },
  filaWarn: { color: palette.goldText },
});
