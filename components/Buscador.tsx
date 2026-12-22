/**
 * El buscador: «¿Qué necesitas?». En el computador vive en la barra de arriba
 * y abre su lista debajo; en el teléfono es una pantalla (app/buscar).
 * Teclado: «/» lo enfoca, flechas para moverse, Enter abre, Escape cierra.
 */
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Fonts, palette } from '@/constants/theme';
import { ACTIVE_MODULE } from '@/data/modules';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { buscar } from '@/lib/buscadorLogic';

export function Buscador({ enBarra, autoFocus }: { enBarra?: boolean; autoFocus?: boolean }) {
  const router = useRouter();
  const { state } = useLifeFlow();
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(!enBarra);
  const [idx, setIdx] = useState(0);
  const input = useRef<TextInput>(null);
  const caja = useRef<View>(null);

  const r = buscar(texto);
  const items = r.tipo === 'lista' ? r.items : [];
  const sinResultado = r.tipo === 'lista' && items.length === 0;

  const cerrar = () => {
    if (!enBarra) return;
    setAbierto(false);
    input.current?.blur();
  };
  const ir = (route: string, params?: Record<string, string>) => {
    let destino = route;
    if (route === 'leccion') {
      const hechas = new Set(state.completedLessons ?? []);
      const l = ACTIVE_MODULE.lessons.find((x) => !hechas.has(x.id)) ?? ACTIVE_MODULE.lessons[0];
      destino = l ? `/lesson/${l.id}` : '/(tabs)/programas';
    }
    setTexto('');
    setIdx(0);
    cerrar();
    const a = (params ? { pathname: destino, params } : destino) as never;
    // En el teléfono el buscador es un paso, no un lugar: «volver» no regresa aquí.
    if (enBarra) router.push(a); else router.replace(a);
  };
  const aNorman = () => ir('/(tabs)/mentor', texto.trim() ? { initialPrompt: texto.trim() } : undefined);
  const abrir = () => {
    if (r.tipo === 'crisis') return;
    if (sinResultado) aNorman();
    else if (items[idx]) ir(items[idx].route);
  };

  // Solo en la barra: «/» desde cualquier parte y clic afuera para cerrar.
  useEffect(() => {
    if (!enBarra || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const tecla = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== '/' || e.ctrlKey || e.metaKey || t?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName ?? '')) return;
      e.preventDefault();
      input.current?.focus();
    };
    const clic = (e: MouseEvent) => {
      const nodo = caja.current as unknown as HTMLElement | null;
      if (nodo && !nodo.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('keydown', tecla);
    document.addEventListener('mousedown', clic);
    return () => {
      document.removeEventListener('keydown', tecla);
      document.removeEventListener('mousedown', clic);
    };
  }, [enBarra]);

  const alTeclear = (key: string, evitar: () => void) => {
    if (key === 'Escape') { setTexto(''); cerrar(); }
    if (key === 'ArrowDown' && items.length) { evitar(); setIdx((i) => (i + 1) % items.length); }
    if (key === 'ArrowUp' && items.length) { evitar(); setIdx((i) => (i - 1 + items.length) % items.length); }
  };

  return (
    <View ref={caja} style={enBarra ? s.barra : undefined}>
      <View style={[s.campo, enBarra && s.campoBarra, abierto && s.campoOn]}>
        <MaterialIcons name="search" size={enBarra ? 18 : 22} color={palette.smoke} />
        <TextInput
          ref={input}
          value={texto}
          onChangeText={(t) => { setTexto(t); setIdx(0); setAbierto(true); }}
          onFocus={() => setAbierto(true)}
          onSubmitEditing={abrir}
          onKeyPress={(e) => alTeclear(e.nativeEvent.key, () => e.preventDefault?.())}
          autoFocus={autoFocus}
          autoCorrect={false}
          returnKeyType="search"
          maxLength={120}
          placeholder="¿Qué necesitas? «No puedo dormir»"
          placeholderTextColor={palette.smoke}
          accessibilityLabel="Buscar en Polaris"
          style={[s.input, enBarra && s.inputBarra]}
        />
        {!!texto && (
          <Pressable onPress={() => { setTexto(''); setIdx(0); input.current?.focus(); }} hitSlop={12} accessibilityRole="button" accessibilityLabel="Borrar la búsqueda">
            <MaterialIcons name="close" size={18} color={palette.smoke} />
          </Pressable>
        )}
      </View>

      {abierto && (
        <View style={enBarra ? s.lista : s.listaPagina} accessibilityLiveRegion="polite">
          {r.tipo === 'crisis' && (
            <View style={s.aviso} accessibilityRole="alert">
              <Text style={s.avisoTitulo}>No tienes que cargar esto a solas.</Text>
              <Text style={s.avisoTexto}>
                Si estás en peligro, llama ahora al número de emergencias de tu país. Y busca a alguien de confianza que pueda estar contigo.
              </Text>
              <Pressable onPress={() => ir('/legal/salud')} accessibilityRole="link" style={s.enlace}>
                <Text style={s.enlaceTexto}>Ver las líneas de ayuda de mi país</Text>
              </Pressable>
            </View>
          )}
          {items.map((d, i) => (
            <Pressable
              key={d.titulo}
              onPress={() => ir(d.route)}
              accessibilityRole="link"
              accessibilityLabel={`${d.titulo}. ${d.detalle}`}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                s.fila, enBarra && s.filaBarra, (pressed || hovered || (enBarra && i === idx)) && s.filaOn,
              ]}>
              <View style={s.filaTexto}>
                <Text style={[s.titulo, enBarra && s.tituloBarra]}>{d.titulo}</Text>
                <Text style={s.detalle}>{d.detalle}</Text>
              </View>
              <MaterialIcons name="arrow-forward" size={18} color={palette.smoke} />
            </Pressable>
          ))}
          {sinResultado && (
            <View style={s.aviso}>
              <Text style={s.avisoTexto}>No lo encontré así. Cuéntaselo a Norman y te lleva.</Text>
              <Pressable onPress={aNorman} accessibilityRole="button" style={s.boton}>
                <Text style={s.botonTexto}>HABLAR CON NORMAN</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

/** La puerta al buscador en el teléfono: parece el campo, abre la pantalla. */
export function PuertaBuscador() {
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.push('/buscar' as never)}
      accessibilityRole="search"
      accessibilityLabel="Buscar: ¿qué necesitas?"
      style={({ pressed }) => [s.campo, s.puerta, pressed && s.filaOn]}>
      <MaterialIcons name="search" size={22} color={palette.smoke} />
      <Text style={s.puertaTexto}>¿Qué necesitas?</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  barra: { flex: 1, maxWidth: 480, zIndex: 30 },
  campo: {
    minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16,
    borderRadius: 8, borderWidth: 1, borderColor: palette.lineHard,
  },
  campoBarra: { minHeight: 44, backgroundColor: palette.black },
  campoOn: { borderColor: palette.ivory },
  // minWidth 0: en web un input no encoge y empujaba la «x» fuera del campo.
  input: {
    flex: 1, minWidth: 0, minHeight: 44, fontFamily: Fonts.sans, fontSize: 18, color: palette.ivory,
    ...Platform.select({ web: { outlineStyle: 'none' } as object, default: {} }),
  },
  inputBarra: { fontSize: 16, minHeight: 40 },
  puerta: { marginBottom: 32 },
  puertaTexto: { fontFamily: Fonts.sans, fontSize: 17, color: palette.ash },

  lista: {
    position: 'absolute', top: 50, left: 0, right: 0, backgroundColor: palette.black,
    borderRadius: 8, borderWidth: 1, borderColor: palette.lineHard, overflow: 'hidden',
  },
  listaPagina: { marginTop: 16 },
  fila: { minHeight: 76, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 16, borderBottomWidth: 1, borderBottomColor: palette.line },
  filaBarra: { minHeight: 60, paddingVertical: 10, paddingHorizontal: 16 },
  filaOn: { backgroundColor: palette.charcoal },
  filaTexto: { flex: 1, gap: 2 },
  titulo: { fontFamily: Fonts.displayRegular, fontWeight: '400', fontSize: 22, lineHeight: 28, color: palette.ivory },
  tituloBarra: { fontSize: 16, lineHeight: 21 },
  detalle: { fontFamily: Fonts.sans, fontSize: 15, lineHeight: 21, color: palette.ash },

  aviso: { padding: 20, gap: 12 },
  avisoTitulo: { fontFamily: Fonts.displayRegular, fontWeight: '400', fontSize: 22, lineHeight: 28, color: palette.ivory },
  avisoTexto: { fontFamily: Fonts.sans, fontSize: 17, lineHeight: 25, color: palette.ivory },
  enlace: { minHeight: 44, justifyContent: 'center' },
  enlaceTexto: { fontFamily: Fonts.sans, fontSize: 16, fontWeight: '600', color: palette.goldText },
  boton: { minHeight: 52, borderRadius: 8, backgroundColor: palette.gold, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  botonTexto: { fontFamily: Fonts.display, fontWeight: '700', fontSize: 13, letterSpacing: 1, color: palette.ink },
});
