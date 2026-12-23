/**
 * Cómo piensas — la pregunta del día, una apuesta para mañana y, si quiere,
 * seguirla con Norman. Una cosa por paso.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BotonOro, Fila, Pantalla, Pliegue } from '@/components/pantalla';
import { Renglones } from '@/components/viva';
import { Fonts, palette, spacing } from '@/constants/theme';
import { renovarAviso } from '@/hooks/use-aviso-pregunta';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { generateUUID } from '@/lib/analytics';
import { CRISIS } from '@/lib/crisis';
import { guardarAviso, guardarEntrada, leerAviso, leerEntradas, llevarANorman, marcarRespondida, ultimaRespondida } from '@/lib/metacognicion';
import {
  APUESTAS, aciertos, compararHoy, diaDePregunta, entradaDe, momentoDe, preguntaDe, sumarDias, type Apuesta, type Entrada,
} from '@/lib/metacognicionLogic';
import { logSilentError } from '@/lib/observability';

const sinAcentos = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export default function PensarScreen() {
  const router = useRouter();
  const { state, userId } = useLifeFlow();
  const { dia } = useLocalSearchParams<{ dia?: string }>();
  // El día se fija al abrir: cruzar la noche escribiendo no cambia la pregunta.
  const [actual, setActual] = useState(() => diaDePregunta(new Date()));
  // Quien toca por la mañana el aviso de anoche responde la pregunta que leyó.
  const hoy = dia && dia === sumarDias(actual, -1) ? dia : actual;
  const [entradas, setEntradas] = useState<Entrada[] | null>(null);
  const [completo, setCompleto] = useState(true);
  const [falla, setFalla] = useState(false);
  const [noGuardo, setNoGuardo] = useState(false);
  const [texto, setTexto] = useState('');
  const [guardando, setGuardando] = useState(false);
  /** El día en que dijo «Hoy no». */
  const [sinApuesta, setSinApuesta] = useState('');

  const cargar = useCallback(() => {
    if (!userId) return;
    setFalla(false);
    (async () => {
      const r = await leerEntradas(userId);
      const respondida = !!entradaDe(hoy, r.entradas);
      // Sin la base solo se cierra el paso si este equipo sabe que ya respondió y no tiene el texto.
      if (!r.completo && !respondida && (await ultimaRespondida(userId)) === hoy) { setFalla(true); return; }
      setCompleto(r.completo);
      setEntradas(r.entradas);
      if (respondida) { await marcarRespondida(userId, hoy); await renovarAviso(userId); }
    })().catch((e) => { logSilentError('metacognicion.leer', e); setFalla(true); });
  }, [userId, hoy]);
  useEffect(cargar, [cargar]);
  // Volver a la app otro día trae la pregunta de ese día, salvo que haya algo escrito.
  const hayTexto = useRef(false);
  useEffect(() => { hayTexto.current = !!texto.trim(); });
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active' && !hayTexto.current) setActual(diaDePregunta(new Date()));
    });
    return () => sub.remove();
  }, []);

  if (!userId || (!entradas && !falla)) {
    return <Pantalla meta="BIENESTAR · MENTE" title="Cómo piensas"><ActivityIndicator color={palette.goldText} /></Pantalla>;
  }
  if (!entradas) {
    return (
      <Pantalla
        meta="BIENESTAR · MENTE" title="Cómo piensas" sub="No pudimos leer lo que has escrito. Revisa tu conexión."
        hero={<BotonOro label="INTENTAR DE NUEVO" onPress={cargar} />}
      />
    );
  }

  const deHoy = entradaDe(hoy, entradas);
  const anteriores = entradas.filter((e) => e !== deHoy);
  const poner = async (e: Entrada) => {
    if (guardando) return;
    setGuardando(true);
    setNoGuardo(false);
    try {
      await guardarEntrada(userId, e);
    } catch (err) {
      logSilentError('metacognicion.guardar', err);
      setNoGuardo(true);
      setGuardando(false);
      return;
    }
    setEntradas([e, ...entradas.filter((x) => x.id !== e.id)]);
    setTexto('');
    await marcarRespondida(userId, hoy).catch((err) => logSilentError('metacognicion.marcar', err));
    renovarAviso(userId).catch((err) => logSilentError('avisos.pregunta', err));
    setGuardando(false);
  };
  const guardar = () => poner({
    id: generateUUID(), title: preguntaDe(hoy), content: texto.trim(),
    created_at: momentoDe(hoy, new Date()), energy_tag: null, linked_metric_date: null,
  });
  const apostar = (valor: Apuesta) => {
    void poner({ ...deHoy!, energy_tag: valor, linked_metric_date: sumarDias(hoy, 1) });
  };
  const avisoNoGuardo = noGuardo && <Text accessibilityRole="alert" style={s.nota}>No se guardó. Revisa tu conexión e inténtalo de nuevo.</Text>;

  const { bien, total } = aciertos(entradas, state.checkIns);
  const pie = (
    <>
      {completo && total > 0 && <Fila label="TE LEES BIEN" value={`${bien} de ${total} veces`} />}
      {anteriores.length > 0 && (
        <Pliegue label="LO QUE HAS PENSADO" value={`${anteriores.length} ${anteriores.length === 1 ? 'día' : 'días'}`} last>
          {anteriores.slice(0, 7).map((e) => (
            <View key={e.id} style={s.antes}>
              <Text style={s.antesPregunta}>{e.title}</Text>
              <Text style={s.antesTexto}>{e.content}</Text>
            </View>
          ))}
        </Pliegue>
      )}
    </>
  );

  // 1 · La pregunta
  if (!deHoy) {
    return (
      <Pantalla
        meta="BIENESTAR · MENTE"
        title={preguntaDe(hoy)}
        sub={(hoy === actual && compararHoy(hoy, entradas, state.checkIns)) || 'Una línea basta. No hay respuesta correcta.'}
        viva={<Renglones palabras={texto.trim() ? texto.trim().split(/\s+/).length : 0} />}>
        <TextInput
          style={s.input}
          multiline
          value={texto}
          onChangeText={setTexto}
          placeholder="Lo primero que aparezca…"
          placeholderTextColor={palette.smoke}
          textAlignVertical="top"
          accessibilityLabel={preguntaDe(hoy)}
        />
        <BotonOro label={guardando ? 'GUARDANDO…' : 'GUARDAR'} onPress={guardar} disabled={!texto.trim() || guardando} />
        {avisoNoGuardo}
        <Text style={s.nota}>Lo escribes para ti. El equipo Polaris puede leerlo para acompañarte.</Text>
        <View style={s.pie}>{pie}</View>
      </Pantalla>
    );
  }

  // Ante una frase de crisis no se apuesta ni se analiza: se muestra ayuda humana.
  if (CRISIS.test(sinAcentos(deHoy.content))) {
    return (
      <Pantalla
        meta="BIENESTAR · MENTE"
        title={'No tienes que\ncargar esto a solas.'}
        sub="Si estás en peligro, llama ahora al número de emergencias de tu país. Y busca a alguien de confianza que pueda estar contigo."
        hero={<BotonOro label="VER LAS LÍNEAS DE AYUDA" onPress={() => router.push('/legal/salud' as never)} />}
      />
    );
  }

  // 2 · La apuesta
  if (!deHoy.energy_tag && sinApuesta !== hoy && hoy === actual) {
    return (
      <Pantalla
        meta="BIENESTAR · MENTE"
        title={'¿Con cuánta energía\nvas a amanecer?'}
        sub="Mañana lo comparas con lo que marques. Así aprendes a leerte."
        hero={(
          <View style={s.apuestas}>
            {APUESTAS.map((a) => (
              <Pressable
                key={a.valor}
                onPress={() => apostar(a.valor)}
                disabled={guardando}
                accessibilityRole="button"
                style={({ pressed }) => [s.apuesta, pressed && { opacity: 0.7 }]}>
                <Text style={s.apuestaTexto}>{a.label}</Text>
              </Pressable>
            ))}
          </View>
        )}>
        {avisoNoGuardo}
        <Pressable onPress={() => setSinApuesta(hoy)} accessibilityRole="button" style={s.enlace}>
          <Text style={s.enlaceTexto}>Hoy no</Text>
        </Pressable>
      </Pantalla>
    );
  }

  // 3 · Listo
  return (
    <Pantalla
      meta="BIENESTAR · MENTE"
      title={'Ya te viste\npensar.'}
      sub={deHoy.content}
      viva={<Renglones palabras={deHoy.content.split(/\s+/).length} />}
      hero={(
        <BotonOro
          label="SEGUIRLO CON NORMAN"
          onPress={() => {
            llevarANorman(`Hoy me pregunté: ${deHoy.title}\n\nEscribí: «${deHoy.content}»\n\nAyúdame a ver cómo lo estoy pensando.`);
            router.push('/(tabs)/mentor?modo=metacognition' as never);
          }}
        />
      )}>
      <OfrecerAviso userId={userId} />
      {pie}
    </Pantalla>
  );
}

/** Solo en el teléfono y solo si todavía no ha dado permiso. */
function OfrecerAviso({ userId }: { userId: string }) {
  const [estado, setEstado] = useState<'oculto' | 'ofrecer' | 'listo' | 'negado'>('oculto');
  useEffect(() => {
    if (Platform.OS === 'web') return;
    import('@/services/notifications')
      .then((N) => N.permisoConcedido()).then((si) => setEstado(si ? 'oculto' : 'ofrecer'))
      .catch((e) => logSilentError('avisos.permiso', e));
  }, []);
  const activar = async () => {
    const N = await import('@/services/notifications');
    if (!(await N.requestNotificationPermissions())) { setEstado('negado'); return; }
    await guardarAviso({ ...(await leerAviso()), on: true });
    await renovarAviso(userId);
    setEstado('listo');
  };
  if (estado === 'oculto') return null;
  if (estado === 'listo') return <Text style={s.nota}>Listo. Una pregunta cada noche. La hora se cambia en Ajustes.</Text>;
  if (estado === 'negado') return <Text style={s.nota}>Tu teléfono tiene los avisos apagados. Puedes encenderlos en su Configuración.</Text>;
  return (
    <Pressable
      onPress={() => { activar().catch((e) => { logSilentError('avisos.activar', e); setEstado('negado'); }); }}
      accessibilityRole="button" style={s.enlace}>
      <Text style={s.enlaceTexto}>Avísame cada noche</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  input: {
    fontFamily: Fonts.sans, fontSize: 17, lineHeight: 26, color: palette.ivory, minHeight: 140,
    borderTopWidth: 1, borderBottomWidth: 1, borderColor: palette.line, paddingVertical: spacing.md, marginBottom: spacing.lg,
  },
  nota: { fontFamily: Fonts.sans, fontSize: 14, lineHeight: 20, color: palette.smoke, marginTop: spacing.md, marginBottom: spacing.md },
  pie: { marginTop: spacing.lg },
  apuestas: { flexDirection: 'row', gap: spacing.sm },
  apuesta: {
    flex: 1, minHeight: 64, borderRadius: 8, borderWidth: 1, borderColor: palette.lineHard,
    alignItems: 'center', justifyContent: 'center',
  },
  apuestaTexto: { fontFamily: Fonts.display, fontWeight: '700', fontSize: 13, letterSpacing: 1, color: palette.ivory },
  enlace: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', marginBottom: spacing.sm },
  enlaceTexto: { fontFamily: Fonts.sans, fontSize: 16, color: palette.ash, textDecorationLine: 'underline' },
  antes: { paddingVertical: spacing.md, gap: 4 },
  antesPregunta: { fontFamily: Fonts.sans, fontSize: 15, lineHeight: 21, color: palette.smoke },
  antesTexto: { fontFamily: Fonts.sans, fontSize: 17, lineHeight: 25, color: palette.ivory },
});
