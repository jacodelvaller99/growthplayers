/**
 * Gramática del panel del equipo: UNA cosa por pantalla.
 *
 * Un titular, a lo sumo un botón amarillo, una lista y lo demás plegado.
 * «Volver» siempre en el mismo lugar. Todas las pantallas del equipo se arman
 * con estas piezas para que nadie tenga que aprender dos veces lo mismo.
 */
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import { createContext, useContext, useState, type ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps,
} from 'react-native';

import { Fonts, palette, spacing } from '@/constants/theme';
import { useBreakpoint } from '@/hooks/use-breakpoint';

/** true dentro de una pantalla amarilla: ahí todo el texto y los trazos van en tinta. */
const EnOro = createContext(false);

export function Paso({
  titulo, detalle, oro = false, texto = false, volver = true, children, pie,
}: {
  titulo: string;
  detalle?: string | null;
  /** Pantalla amarilla entera: solo la decisión de Hoy. */
  oro?: boolean;
  /** El titular es una frase larga (un guion, una respuesta): baja un escalón. */
  texto?: boolean;
  /** `false` en las pestañas; una función para volver dentro de la misma pantalla. */
  volver?: boolean | (() => void);
  children?: ReactNode;
  /** Lo secundario, abajo del todo. */
  pie?: ReactNode;
}) {
  const { isDesktop } = useBreakpoint();
  const router = useRouter();
  const atras = () => {
    if (typeof volver === 'function') return volver();
    if (router.canGoBack?.()) router.back();
    else router.replace('/admin' as never);
  };
  const size = isDesktop ? (texto ? 38 : 60) : (texto ? 25 : 34);
  const tinta = oro ? palette.ink : palette.ivory;
  return (
    <EnOro.Provider value={oro}>
      <ScrollView
        style={[s.root, oro && s.rootOro]}
        contentContainerStyle={[s.content, isDesktop && s.contentDesk]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={s.inner}>
          {volver !== false && (
            <Pressable onPress={atras} accessibilityRole="button" accessibilityLabel="Volver" hitSlop={8} style={s.back}>
              <MaterialIcons name="arrow-back" size={18} color={oro ? palette.ink : palette.ash} />
              <Text style={[s.backText, oro && s.enTinta]}>Volver</Text>
            </Pressable>
          )}
          <Text
            accessibilityRole="header"
            style={[s.title, { fontSize: size, lineHeight: Math.round(size * (texto ? 1.24 : 1.1)), color: tinta }]}>
            {titulo}
          </Text>
          {!!detalle && <Text style={[s.detalle, oro && s.enTinta]}>{detalle}</Text>}
          {children}
          {!!pie && <View style={s.pie}>{pie}</View>}
        </View>
      </ScrollView>
    </EnOro.Provider>
  );
}

/** El único botón lleno de la pantalla. */
export function Boton({
  label, onPress, busy = false, disabled = false,
}: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean }) {
  const oro = useContext(EnOro);
  const off = busy || disabled;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy }}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        s.go, oro && s.goEnOro, (pressed || hovered) && s.press, off && s.off,
      ]}>
      {busy && <ActivityIndicator size="small" color={oro ? palette.paper : palette.ink} />}
      <Text style={[s.goText, oro && s.goTextEnOro]}>{label}</Text>
    </Pressable>
  );
}

/** Acción secundaria: texto subrayado, sin caja. */
export function Discreto({ label, onPress, peligro = false, disabled = false }: {
  label: string; onPress: () => void; peligro?: boolean; disabled?: boolean;
}) {
  const oro = useContext(EnOro);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [s.quiet, (pressed || disabled) && { opacity: 0.6 }]}>
      <Text style={[s.quietText, peligro && { color: palette.danger }, oro && s.enTinta]}>{label}</Text>
    </Pressable>
  );
}

export interface Renglon {
  key?: string;
  titulo: string;
  detalle?: string | null;
  onPress: () => void;
}

export function Lista({ items }: { items: Renglon[] }) {
  return (
    <View style={s.list}>
      {items.map((it, i) => (
        <Pressable
          key={it.key ?? `${it.titulo}-${i}`}
          onPress={it.onPress}
          accessibilityRole="button"
          accessibilityLabel={it.detalle ? `${it.titulo}. ${it.detalle}` : it.titulo}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [s.row, (pressed || hovered) && s.press]}>
          <View style={s.rowText}>
            <Text style={s.rowTitle}>{it.titulo}</Text>
            {!!it.detalle && <Text style={s.rowSub} numberOfLines={2}>{it.detalle}</Text>}
          </View>
          <MaterialIcons name="arrow-forward" size={20} color={palette.goldText} />
        </Pressable>
      ))}
    </View>
  );
}

/** Lista para marcar (acuerdos): tocar la fila entera la marca. */
export function Marcar({ items }: {
  items: { key: string; titulo: string; detalle?: string | null; hecho: boolean; busy?: boolean; onPress: () => void }[];
}) {
  return (
    <View style={s.list}>
      {items.map((it) => (
        <Pressable
          key={it.key}
          onPress={it.onPress}
          disabled={it.busy}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: it.hecho, busy: it.busy }}
          accessibilityLabel={it.titulo}
          style={({ pressed }) => [s.row, s.rowCheck, (pressed || it.busy) && s.press]}>
          <MaterialIcons
            name={it.hecho ? 'check-box' : 'check-box-outline-blank'}
            size={26}
            color={it.hecho ? palette.goldText : palette.ash}
          />
          <View style={s.rowText}>
            <Text style={[s.rowTitle, it.hecho && s.rowDone]}>{it.titulo}</Text>
            {!!it.detalle && <Text style={s.rowSub}>{it.detalle}</Text>}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

/** Todo lo que no hace falta ver de una. Cerrado, no monta su contenido. */
export function Pliegue({ titulo, children, abierto = false }: { titulo: string; children: ReactNode; abierto?: boolean }) {
  const [open, setOpen] = useState(abierto);
  return (
    <View style={s.fold}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={titulo}
        style={s.foldHead}>
        <Text style={s.foldTitle}>{titulo}</Text>
        <MaterialIcons name={open ? 'remove' : 'add'} size={22} color={palette.ash} />
      </Pressable>
      {open && <View style={s.foldBody}>{children}</View>}
    </View>
  );
}

/** Título y texto, en orden fijo. Lo que falta dice «Por llenar»: nunca se esconde. */
export function Partes({ partes, voz = false }: {
  partes: readonly (readonly [string, string | null | undefined])[];
  /** Texto para leer en voz alta: más claro, se distingue de las notas. */
  voz?: boolean;
}) {
  return (
    <View style={s.partes}>
      {partes.map(([k, v]) => (
        <View key={k}>
          <Text style={s.parteTitulo}>{k}</Text>
          <Text selectable style={[s.parteTexto, voz && { color: palette.ivory }, !v?.trim() && s.falta]}>{v?.trim() || 'Por llenar'}</Text>
        </View>
      ))}
    </View>
  );
}

export function Campo({ label, ayuda, style, ...input }: TextInputProps & { label: string; ayuda?: string }) {
  return (
    <View style={s.campo}>
      <Text style={s.campoLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={palette.smoke}
        {...input}
        style={[s.input, input.multiline && s.inputMulti, style]}
      />
      {!!ayuda && <Text style={s.nota}>{ayuda}</Text>}
    </View>
  );
}

export function Nota({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return (
    <Text accessibilityLiveRegion="polite" style={[s.nota, s.notaSuelta, error && { color: palette.danger }]}>{children}</Text>
  );
}

export function Cargando({ texto = 'Un momento…' }: { texto?: string }) {
  return (
    <View style={s.cargando}>
      <ActivityIndicator color={palette.goldText} />
      <Text style={s.nota}>{texto}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.black },
  rootOro: { backgroundColor: palette.gold },
  content: { flexGrow: 1, paddingHorizontal: 20, paddingTop: spacing.xxl, paddingBottom: 64 },
  contentDesk: { paddingHorizontal: 72, paddingTop: 56, paddingBottom: 72 },
  inner: { flexGrow: 1, width: '100%', maxWidth: 960, alignSelf: 'center' },
  enTinta: { color: palette.ink },

  back: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, minHeight: 44, marginBottom: spacing.md },
  backText: { fontFamily: Fonts.sans, fontSize: 17, color: palette.ash },
  title: { fontFamily: Fonts.displayRegular, fontWeight: '400', letterSpacing: -0.6, maxWidth: 820 },
  detalle: { marginTop: 18, fontFamily: Fonts.sans, fontSize: 20, lineHeight: 30, color: palette.ash, maxWidth: 640 },
  pie: { marginTop: 'auto', paddingTop: 40, gap: 4, alignItems: 'flex-start' },

  go: {
    marginTop: spacing.xxl, minHeight: 52, paddingHorizontal: 26, borderRadius: 10, alignSelf: 'flex-start',
    flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.gold,
  },
  goEnOro: { backgroundColor: palette.ink },
  goText: { fontFamily: Fonts.display, fontWeight: '700', fontSize: 13, letterSpacing: 0.6, color: palette.ink, textAlign: 'center' },
  goTextEnOro: { color: palette.paper },
  press: { opacity: 0.8 },
  off: { opacity: 0.5 },
  quiet: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  quietText: { fontFamily: Fonts.sans, fontSize: 17, color: palette.ash, textDecorationLine: 'underline' },

  list: { marginTop: 28 },
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 20,
    minHeight: 72, paddingVertical: 12, borderTopWidth: 1, borderTopColor: palette.line,
  },
  rowCheck: { justifyContent: 'flex-start', gap: 16 },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { fontFamily: Fonts.sans, fontSize: 19, lineHeight: 26, color: palette.ivory },
  rowSub: { fontFamily: Fonts.sans, fontSize: 15, lineHeight: 21, color: palette.ash },
  rowDone: { color: palette.smoke, textDecorationLine: 'line-through' },

  fold: { marginTop: spacing.xl, borderTopWidth: 1, borderTopColor: palette.line },
  foldHead: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  foldTitle: { flex: 1, fontFamily: Fonts.sans, fontSize: 17, color: palette.ash },
  foldBody: { paddingBottom: spacing.xl },

  partes: { marginTop: spacing.xl, gap: 20, maxWidth: 640 },
  parteTitulo: { fontFamily: Fonts.sansBold, fontWeight: '700', fontSize: 17, lineHeight: 24, color: palette.ivory },
  parteTexto: { marginTop: 2, fontFamily: Fonts.sans, fontSize: 17, lineHeight: 26, color: palette.ash },
  falta: { color: palette.smoke },

  campo: { marginTop: spacing.xl, maxWidth: 640, width: '100%' },
  campoLabel: { fontFamily: Fonts.sans, fontSize: 17, color: palette.ash },
  input: {
    marginTop: 8, minHeight: 52, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 10,
    borderWidth: 1, borderColor: palette.smoke, backgroundColor: palette.black,
    fontFamily: Fonts.sans, fontSize: 17, color: palette.ivory,
  },
  inputMulti: { minHeight: 120, lineHeight: 26, textAlignVertical: 'top' },
  nota: { fontFamily: Fonts.sans, fontSize: 15, lineHeight: 22, color: palette.ash },
  notaSuelta: { marginTop: spacing.md, maxWidth: 640 },
  cargando: { flex: 1, minHeight: 240, alignItems: 'center', justifyContent: 'center', gap: spacing.md, backgroundColor: palette.black },
});
