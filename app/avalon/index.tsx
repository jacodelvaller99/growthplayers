/**
 * Avalon — tres victorias al día durante 21 días. Quien no tiene la puerta abierta ve tres preguntas para pedir entrar.
 * El avance es privado hasta que cada persona decide compartirlo.
 */
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BotonOro, Fila, Pantalla, Pliegue } from '@/components/pantalla';
import { Fonts, palette, spacing } from '@/constants/theme';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { usePuertas } from '@/hooks/use-puertas';
import { logSilentError } from '@/lib/observability';
import { compartirAvance, fetchGrupo, fetchReto, fetchSala, marcarVictoria, miSolicitud, pedirEntrada, type Reto, type Solicitud } from '@/lib/puertas';
import { DIAS_DEL_RETO, diaDelReto, diasCompletos, ESFERAS, PREGUNTAS, VICTORIAS, type Victoria } from '@/lib/puertasLogic';
import { localDateKey } from '@/lib/utils';

const Aviso = ({ texto }: { texto: string }) => <Text accessibilityLiveRegion="polite" style={s.aviso}>{texto}</Text>;
const Cargando = () => <Pantalla meta="AVALON" title="Avalon."><ActivityIndicator color={palette.goldText} /></Pantalla>;
const Falla = ({ otra }: { otra: () => void }) => (
  <Pantalla meta="AVALON" title="No pudimos abrirlo." sub="Puede ser la conexión." hero={<BotonOro label="INTENTAR DE NUEVO" onPress={otra} />} />
);

export default function AvalonScreen() {
  const { userId } = useLifeFlow();
  const { puertas, falla, leer } = usePuertas();
  const avalon = puertas?.find((p) => p.id === 'avalon');
  if (!puertas && !falla) return <Cargando />;
  if (!avalon || !userId) return <Falla otra={() => { void leer(); }} />;
  return avalon.abierta ? <Adentro userId={userId} /> : <Afuera userId={userId} />;
}

function Afuera({ userId }: { userId: string }) {
  const [estado, setEstado] = useState<Solicitud | null | undefined>(undefined);
  const [falla, setFalla] = useState(false);
  const [r, setR] = useState<string[]>(PREGUNTAS.map(() => ''));
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState(false);
  const cargar = useCallback(async () => {
    setFalla(false);
    try { setEstado(await miSolicitud(userId, 'avalon')); } catch (e) { logSilentError('avalon.solicitud', e); setFalla(true); }
  }, [userId]);
  useEffect(() => { void cargar(); }, [cargar]);

  if (falla) return <Falla otra={() => { void cargar(); }} />;
  if (estado === undefined) return <Cargando />;
  if (estado === 'pendiente') return <Pantalla meta="AVALON" title="Ya la recibimos." sub="Norman lee cada respuesta. Cuando te abra la puerta, la verás aquí." />;
  if (estado === 'rechazada') return <Pantalla meta="AVALON" title="Todavía no." sub="No es un no para siempre. Háblalo con tu mentor en la próxima sesión." />;

  const enviar = async () => {
    setOcupado(true); setError(false);
    try {
      await pedirEntrada('avalon', PREGUNTAS.map((pregunta, i) => ({ pregunta, respuesta: r[i]!.trim() })));
      setEstado('pendiente');
    } catch (e) { logSilentError('avalon.pedir', e); setError(true); }
    setOcupado(false);
  };
  return (
    <Pantalla meta="AVALON" title="Tres preguntas." sub="Avalon es para quien lidera y quiere hacerlo acompañado. Solo el equipo que aprueba las entradas lee lo que escribas.">
      {PREGUNTAS.map((p, i) => (
        <View key={p} style={s.campo}>
          <Text style={s.pregunta}>{p}</Text>
          <TextInput value={r[i]} onChangeText={(t) => setR((x) => x.map((v, j) => (j === i ? t : v)))} multiline maxLength={1000}
            accessibilityLabel={p} placeholder="Con tus palabras" placeholderTextColor={palette.smoke} style={s.input} />
        </View>
      ))}
      {error && <Aviso texto="No se envió. Lo que escribiste sigue aquí; inténtalo de nuevo." />}
      <BotonOro label={ocupado ? 'ENVIANDO…' : 'PEDIR ENTRADA'} disabled={ocupado || r.some((x) => x.trim().length < 3)} onPress={() => { void enviar(); }} />
    </Pantalla>
  );
}

function Adentro({ userId }: { userId: string }) {
  const router = useRouter();
  const hoy = localDateKey(new Date());
  const [reto, setReto] = useState<Reto | null>(null);
  const [falla, setFalla] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [grupo, setGrupo] = useState<{ nombre: string; dias: number }[] | null>(null);
  const [sala, setSala] = useState<Awaited<ReturnType<typeof fetchSala>>>(null);

  const cargar = useCallback(async () => {
    setFalla(false);
    try { setReto(await fetchReto(userId, hoy)); } catch (e) { logSilentError('avalon.reto', e); setFalla(true); return; }
    fetchGrupo().then(setGrupo, (e) => logSilentError('avalon.grupo', e));
    fetchSala('avalon').then(setSala, (e) => logSilentError('avalon.sala', e));
  }, [userId, hoy]);
  useEffect(() => { void cargar(); }, [cargar]);

  if (falla) return <Falla otra={() => { void cargar(); }} />;
  if (!reto) return <Cargando />;

  const deHoy = reto.dias.find((d) => d.dia === hoy) ?? { dia: hoy, fisica: false, mental: false, espiritual: false };
  const hechas = VICTORIAS.filter((v) => deHoy[v.id]).length;
  const dia = diaDelReto(reto.inicio, hoy);
  const completos = diasCompletos(reto.dias, reto.inicio);
  const poner = (cual: Victoria, valor: boolean) => setReto((x) => {
    if (!x) return x;
    const actual = x.dias.find((d) => d.dia === hoy) ?? { dia: hoy, fisica: false, mental: false, espiritual: false };
    return { ...x, dias: [{ ...actual, [cual]: valor }, ...x.dias.filter((d) => d.dia !== hoy)] };
  });
  const marcar = async (cual: Victoria) => {
    const valor = !deHoy[cual];
    setAviso(null); poner(cual, valor);
    try { await marcarVictoria(userId, hoy, cual, valor); }
    catch (e) { logSilentError('avalon.marcar', e); poner(cual, !valor); setAviso('No se guardó. Inténtalo de nuevo.'); }
  };
  const compartir = async () => {
    const valor = !reto.comparte;
    setAviso(null);
    try {
      await compartirAvance(userId, valor);
      setReto((x) => x && { ...x, comparte: valor });
      setGrupo(await fetchGrupo());
    } catch (e) { logSilentError('avalon.compartir', e); setAviso('No se guardó. Inténtalo de nuevo.'); }
  };
  return (
    <Pantalla
      meta="AVALON"
      metaRight={dia <= DIAS_DEL_RETO ? `DÍA ${dia} / ${DIAS_DEL_RETO}` : `${completos} / ${DIAS_DEL_RETO} DÍAS`}
      title={hechas === 3 ? 'Día ganado.' : 'Tres victorias.'}
      sub={hechas === 3 ? 'Persigue el estado, no el resultado.' : 'Toca cada una cuando la tengas.'}>
      {VICTORIAS.map((v) => (
        <Pressable key={v.id} onPress={() => { void marcar(v.id); }} accessibilityRole="checkbox" accessibilityState={{ checked: deHoy[v.id] }}
          accessibilityLabel={`${v.titulo}. ${v.detalle}`} style={({ pressed }) => [s.victoria, pressed && s.tocada]}>
          <MaterialIcons name={deHoy[v.id] ? 'check-circle' : 'radio-button-unchecked'} size={32} color={deHoy[v.id] ? palette.goldText : palette.smoke} />
          <View style={s.texto}>
            <Text style={s.nombre}>{v.titulo}</Text>
            <Text style={s.detalle}>{v.detalle}</Text>
          </View>
        </Pressable>
      ))}
      {!!aviso && <Aviso texto={aviso} />}
      <Pliegue label="TU GRUPO" value={`Llevas ${completos} ${completos === 1 ? 'día completo' : 'días completos'}`}>
        <Pressable onPress={() => { void compartir(); }} accessibilityRole="switch" accessibilityState={{ checked: reto.comparte }}
          accessibilityLabel="Compartir mi avance con el grupo" style={s.compartir}>
          <MaterialIcons name={reto.comparte ? 'check-box' : 'check-box-outline-blank'} size={24} color={palette.goldText} />
          <Text style={s.detalle}>Compartir mi avance. Ven tu primer nombre y cuántos días llevas, nada más.</Text>
        </Pressable>
        {grupo === null ? <Text style={s.detalle}>No pudimos leer el grupo.</Text>
          : grupo.length === 0 ? <Text style={s.detalle}>Nadie lo comparte todavía.</Text>
            : grupo.map((g, i) => <Fila key={`${g.nombre}-${i}`} label={g.nombre.toUpperCase()} value={`${g.dias} de ${DIAS_DEL_RETO}`} />)}
      </Pliegue>
      <Pliegue label="CUATRO ESFERAS" value="Cuerpo, mente, relaciones y dinero">
        {ESFERAS.map((e) => (
          <View key={e.titulo} style={s.esfera}>
            <Text style={s.pregunta}>{e.titulo}</Text>
            {e.lugares.map((l) => <Fila key={l.ruta} label={l.titulo.toUpperCase()} value="Abrir" onPress={() => router.push(l.ruta as never)} />)}
          </View>
        ))}
      </Pliegue>
      {sala?.eventos.map((e) => (
        <Fila key={e.id} label={new Date(e.starts_at).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }).toUpperCase()} value={e.title}
          onPress={() => router.push(`/comunidad/eventos/${e.id}` as never)} />
      ))}
      {!!sala && <Fila label="LA SALA" value="Lo que se habla aquí se queda aquí" onPress={() => router.push(`/comunidad/espacios/${sala.id}` as never)} last />}
    </Pantalla>
  );
}

const s = StyleSheet.create({
  campo: { marginBottom: spacing.lg },
  pregunta: { fontFamily: Fonts.sans, fontSize: 18, color: palette.ivory, marginBottom: spacing.sm },
  input: {
    fontFamily: Fonts.sans, fontSize: 16, lineHeight: 24, color: palette.ivory, minHeight: 88, padding: spacing.md, textAlignVertical: 'top',
    borderWidth: 1, borderColor: palette.line, borderRadius: 8,
  },
  victoria: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 76, borderBottomWidth: 1, borderBottomColor: palette.line },
  tocada: { opacity: 0.7 },
  texto: { flex: 1 },
  nombre: { fontFamily: Fonts.display, fontWeight: '700', fontSize: 18, color: palette.ivory },
  detalle: { flexShrink: 1, fontFamily: Fonts.sans, fontSize: 15, lineHeight: 22, color: palette.ash },
  compartir: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, marginBottom: spacing.sm },
  esfera: { marginBottom: spacing.lg },
  aviso: { fontFamily: Fonts.sans, fontSize: 15, color: palette.goldText, marginVertical: spacing.md },
});
