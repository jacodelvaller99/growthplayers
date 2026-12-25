/** Piezas de El Círculo sobre la gramática de `pantalla.tsx`: leer con aviso de fallo, renglones, campos y opciones. */
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { ENV } from '@/app/config/env';
import { Avatar } from '@/components/Avatar';
import { BotonOro, Pantalla } from '@/components/pantalla';
import { Fonts, palette, spacing } from '@/constants/theme';
import { logSilentError } from '@/lib/observability';

/** Lee al entrar. `falla` y «no hay nada» son distintos: la pantalla nunca los confunde. */
export function useCarga<T>(leer: () => Promise<T>) {
  const [d, setD] = useState<T | null>(null);
  const [falla, setFalla] = useState(false);
  const cargar = useCallback(async () => {
    try { setD(await leer()); setFalla(false); } catch (e) { logSilentError('circulo.cargar', e); setFalla(true); }
  }, [leer]);
  useEffect(() => { void cargar(); }, [cargar]);
  return { d, setD, falla, cargar };
}

/** Lo que se ve cuando todavía no hay datos: apagado, sin conexión o leyendo. */
export function SinDatos({ meta, falla, otra }: { meta: string; falla: boolean; otra: () => void }) {
  if (!ENV.socialSpacesEnabled) return <Pantalla meta={meta} title="Muy pronto." sub="Eventos, espacios y conexiones entre miembros." />;
  if (falla) return <Pantalla meta={meta} title="No pudimos abrirlo." sub="Puede ser la conexión." hero={<BotonOro label="INTENTAR DE NUEVO" onPress={otra} />} />;
  return <Pantalla meta={meta} title="Un momento."><ActivityIndicator color={palette.goldText} /></Pantalla>;
}

/** Un nombre, una línea de detalle y a lo sumo una acción a la derecha. */
export function Renglon({ titulo, detalle, persona, onPress, accion }: {
  titulo: string; detalle?: string | null; persona?: { id: string; avatar?: string | null }; onPress?: () => void; accion?: ReactNode;
}) {
  return (
    <View style={s.renglon}>
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={detalle ? `${titulo}. ${detalle}` : titulo}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [s.renglonToca, (pressed || hovered) && !!onPress && s.press]}>
        {persona && <Avatar id={persona.id} name={titulo} uri={persona.avatar ?? undefined} size={40} />}
        <View style={s.renglonTexto}>
          <Text style={s.titulo}>{titulo}</Text>
          {!!detalle && <Text style={s.detalle} numberOfLines={2}>{detalle}</Text>}
        </View>
        {!!onPress && !accion && <MaterialIcons name="arrow-forward" size={18} color={palette.smoke} />}
      </Pressable>
      {!!accion && <View>{accion}</View>}
    </View>
  );
}

/** Acción secundaria: texto subrayado, sin caja. */
export function Discreto({ label, onPress, disabled, peligro, accessibilityLabel }: {
  label: string; onPress: () => void; disabled?: boolean; peligro?: boolean; accessibilityLabel?: string;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }} style={({ pressed }) => [s.discreto, (pressed || disabled) && s.press]}>
      <Text style={[s.discretoTexto, peligro && { color: palette.danger }]}>{label}</Text>
    </Pressable>
  );
}

export function Campo({ label, ...input }: TextInputProps & { label: string }) {
  return (
    <View style={s.campo}>
      <Text style={s.etiqueta}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={palette.smoke} {...input} style={[s.input, input.multiline && s.inputAlto]} />
    </View>
  );
}

/** Escoger una de varias. */
export function Opciones<T extends string | number | null>({ label, opciones, valor, elegir, disabled }: {
  label: string; opciones: readonly { valor: T; texto: string }[]; valor: T | undefined; elegir: (v: T) => void; disabled?: boolean;
}) {
  return (
    <View style={s.campo} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text style={s.etiqueta}>{label}</Text>
      <View style={s.opciones}>
        {opciones.map((o) => {
          const on = o.valor === valor;
          return (
            <Pressable key={String(o.valor)} onPress={() => elegir(o.valor)} disabled={disabled} accessibilityRole="radio"
              accessibilityLabel={`${label}: ${o.texto}`} accessibilityState={{ selected: on, disabled: !!disabled }}
              style={({ pressed }) => [s.opcion, on && s.opcionOn, (pressed || disabled) && s.press]}>
              <Text style={[s.opcionTexto, on && s.opcionTextoOn]}>{o.texto}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Aviso({ children, error }: { children: ReactNode; error?: boolean }) {
  return <Text accessibilityLiveRegion="polite" style={[s.aviso, error && { color: palette.danger }]}>{children}</Text>;
}
export const Titulo = ({ children }: { children: ReactNode }) => <Text accessibilityRole="header" style={s.seccion}>{children}</Text>;

const s = StyleSheet.create({
  press: { opacity: 0.6 },
  renglon: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: palette.line },
  renglonToca: { flex: 1, minWidth: 0, minHeight: 68, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  renglonTexto: { flex: 1, minWidth: 0, gap: 2 },
  titulo: { fontFamily: Fonts.sans, fontSize: 18, lineHeight: 24, color: palette.ivory },
  detalle: { fontFamily: Fonts.sans, fontSize: 15, lineHeight: 21, color: palette.ash },
  discreto: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  discretoTexto: { fontFamily: Fonts.sans, fontSize: 16, color: palette.ash, textDecorationLine: 'underline' },
  campo: { marginBottom: spacing.xl, maxWidth: 720, width: '100%' },
  etiqueta: { fontFamily: Fonts.sans, fontSize: 17, lineHeight: 24, color: palette.ivory, marginBottom: 8 },
  input: {
    minHeight: 52, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 8, borderWidth: 1, borderColor: palette.line,
    fontFamily: Fonts.sans, fontSize: 17, color: palette.ivory,
  },
  inputAlto: { minHeight: 96, lineHeight: 24, textAlignVertical: 'top' },
  opciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcion: { minHeight: 44, minWidth: 44, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: palette.line, alignItems: 'center', justifyContent: 'center' },
  opcionOn: { backgroundColor: palette.gold, borderColor: palette.gold },
  opcionTexto: { fontFamily: Fonts.sans, fontSize: 16, color: palette.ivory },
  opcionTextoOn: { color: palette.ink, fontWeight: '700' },
  aviso: { fontFamily: Fonts.sans, fontSize: 16, lineHeight: 23, color: palette.ash, marginVertical: 12, maxWidth: 640 },
  seccion: { marginTop: 40, marginBottom: 12, fontFamily: Fonts.displayRegular, fontWeight: '400', fontSize: 24, lineHeight: 30, color: palette.ivory },
});
