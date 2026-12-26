/**
 * Contenido y mentorías — de qué se está hablando y qué se hace con eso.
 *
 * La portada dice los tres temas de la semana, el mes o el año (más grande = más
 * personas) y ofrece un solo paso: el que sigue. Lo demás son cuatro renglones.
 */
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { Boton, Campo, Cargando, Discreto, Lista, Nota, Partes, Paso, Pliegue } from '@/components/admin/paso';
import { Aparece } from '@/components/Aparece';
import { Fonts, palette, spacing } from '@/constants/theme';
import { PERFILES } from '@/data/fabrica';
import { SESSION_TOPICS, type SessionTopic } from '@/data/sessionTopics';
import { useFullPanel } from '@/hooks/use-admin-role';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { comandoClaude, crearPieza, fetchLunes, fetchPiezas, moverPieza } from '@/lib/admin/contenido';
import {
  comoToma, enCamino, esEnlace, GRUPOS_TOMA, pasoDe, PASOS, resumenTomas, temasSinPieza, textoDePieza, type Estado, type Pieza,
} from '@/lib/admin/contenidoLogic';
import { HOJAS } from '@/lib/admin/fabricaLogic';
import { perfilDe, temaDelAnuncio, temaDelLunes } from '@/lib/admin/prepararLogic';
import { fetchLoHablado } from '@/lib/admin/queries';
import { conteoHablado, PERIODOS, type Conteo, type Periodo, type TemaHablado } from '@/lib/memoryLogic';
import { logSilentError } from '@/lib/observability';

export const RUTA = '/admin/fabrica';
type Carga<T> = T | 'cargando' | 'error';
export const listo = <T,>(c: Carga<T>): c is T => c !== 'cargando' && c !== 'error';

/** Lee algo al entrar. Si falla se dice; nunca se confunde con «no hay». */
export function useCarga<T>(leer: () => Promise<T>, nombre: string) {
  const [dato, setDato] = useState<Carga<T>>('cargando');
  const cargar = useCallback(() => {
    setDato('cargando');
    leer().then(setDato as (t: T) => void, (e) => { logSilentError(nombre, e); setDato('error'); });
  }, [leer, nombre]);
  useEffect(cargar, [cargar]);
  return [dato, setDato, cargar] as const;
}

/** Copia en el navegador; en el teléfono abre compartir. Dice si pudo. */
export async function llevar(texto: string): Promise<boolean> {
  try {
    // ponytail: en el teléfono se comparte (WhatsApp, Notas) en vez de sumar una librería de portapapeles.
    if (Platform.OS === 'web') await navigator.clipboard.writeText(texto);
    else await Share.share({ message: texto });
    return true;
  } catch {
    return false;
  }
}

/** Botón que copia y lo confirma en su propio texto. */
function Llevar({ label, texto }: { label: string; texto: string }) {
  const [pudo, setPudo] = useState<boolean | null>(null);
  return (
    <>
      <Discreto label={pudo && Platform.OS === 'web' ? 'Copiado' : label} onPress={async () => setPudo(await llevar(texto))} />
      {pudo === false && <Nota error>No se pudo copiar. Selecciona el texto a mano.</Nota>}
    </>
  );
}

// ─── Portada ─────────────────────────────────────────────────────────────────
const NOMBRE: Record<Periodo, string> = { semana: 'Semana', mes: 'Mes', anio: 'Año' };
const CUANDO: Record<Periodo, string> = { semana: 'esta semana', mes: 'este mes', anio: 'este año' };
const quienes = (t: TemaHablado) => (t.de === 'base' ? 'Todavía no se repite, pero siempre sirve' : `${t.personas.length} personas ${CUANDO[t.de]}`);

/** «10 personas lo trajeron este año.» */
export function cuantos(sesiones: { user_id: string }[]): string {
  const n = new Set(sesiones.map((x) => x.user_id)).size;
  return n === 1 ? '1 persona lo trajo este año.' : n ? `${n} personas lo trajeron este año.` : 'Todavía nadie lo ha traído a una mentoría.';
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
/** «14 mentorías con 9 personas.» */
const frase = (c: Conteo) => (c.mentorias ? `${plural(c.mentorias, 'mentoría', 'mentorías')} con ${plural(c.personas, 'persona', 'personas')}.` : 'Ninguna mentoría todavía.');
const ANTERIOR: Record<Periodo, string> = { semana: 'la semana anterior', mes: 'el mes anterior', anio: '' };
/** «3 más que la semana anterior.» Vacío si no hay con qué comparar. */
function cambio(ahora: number, antes: number | null, periodo: Periodo): string {
  if (antes == null) return '';
  if (ahora === antes) return `Igual que ${ANTERIOR[periodo]}.`;
  return `${Math.abs(ahora - antes)} ${ahora > antes ? 'más' : 'menos'} que ${ANTERIOR[periodo]}.`;
}

function Periodos({ valor, onChange }: { valor: Periodo; onChange: (p: Periodo) => void }) {
  return (
    <View style={s.periodos} accessibilityRole="tablist">
      {PERIODOS.map(({ id }) => (
        <Pressable
          key={id}
          onPress={() => onChange(id)}
          accessibilityRole="tab"
          accessibilityState={{ selected: id === valor }}
          style={[s.periodo, id === valor && s.periodoOn]}>
          <Text style={[s.periodoText, id === valor && s.periodoTextOn]}>{NOMBRE[id]}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Portada() {
  const router = useRouter();
  const [hablado, , releer] = useCarga(fetchLoHablado, 'contenido.temas');
  const [piezas, setPiezas, releerPiezas] = useCarga(fetchPiezas, 'contenido.piezas');
  const [dados] = useCarga(fetchLunes, 'contenido.lunes');
  const [periodo, setPeriodo] = useState<Periodo>('semana');
  const [escribiendo, setEscribiendo] = useState<string | null>(null);
  const [fallo, setFallo] = useState(false);
  const ir = (q: string) => router.push(`${RUTA}?u=${q}` as never);

  const temas = listo(hablado) ? hablado.temas[periodo] : [];
  const porAprobar = listo(piezas) ? piezas.filter((p) => p.estado === 'propuesta').length : 0;
  const faltan = listo(piezas) ? temasSinPieza(temas, piezas) : [];

  // Cada renglón ya trae la propuesta: el tema que se repite y a quién hablarle.
  const lunes = listo(hablado) && dados !== 'cargando' ? temaDelLunes(hablado.temas, listo(dados) ? dados : []) : null;
  const anuncio = listo(hablado) ? temaDelAnuncio(hablado.temas) : null;

  const escribir = async () => {
    if (!listo(hablado) || !listo(piezas) || escribiendo) return;
    setFallo(false);
    let van = piezas;
    for (const [n, t] of faltan.entries()) {
      setEscribiendo(`ESCRIBIENDO ${n + 1} DE ${faltan.length}`);
      try {
        van = [await crearPieza(t.topic, hablado, van), ...van];
        setPiezas(van);
      } catch (e) {
        logSilentError('contenido.escribir', e);
        setFallo(true);
        break;
      }
    }
    setEscribiendo(null);
  };

  return (
    <Paso volver={false} texto titulo={listo(hablado) ? `De qué se habló ${CUANDO[periodo]}.` : 'De qué se está hablando.'}>
      {hablado === 'error' ? (
        <>
          <Nota error>No pudimos leer las mentorías. Revisa tu conexión.</Nota>
          <Discreto label="Intentar otra vez" onPress={releer} />
        </>
      ) : hablado === 'cargando' ? <Nota>Leyendo las mentorías…</Nota> : (
        <>
          <Periodos valor={periodo} onChange={setPeriodo} />
          <Nota>{frase(conteoHablado(hablado.sesiones, periodo))}</Nota>
          {!temas.some((t) => t.de === periodo) && <Nota>{`Todavía no se repite un tema ${CUANDO[periodo]}. Mientras, estos.`}</Nota>}
          <Aparece key={periodo}>
            {temas.map((t, n) => <Tema key={t.topic} tema={t} lugar={n} onPress={() => ir(`tema&i=${SESSION_TOPICS.indexOf(t.topic)}`)} />)}
          </Aparece>
          <Discreto label="Ver todo lo que se habló" onPress={() => ir(`todo&p=${periodo}`)} />
        </>
      )}

      {listo(piezas) && (porAprobar > 0 && !escribiendo ? (
        <Boton label={porAprobar === 1 ? 'REVISAR 1 VIDEO' : `REVISAR ${porAprobar} VIDEOS`} onPress={() => ir('camino')} />
      ) : (faltan.length > 0 || escribiendo) && (
        <>
          <Boton
            label={escribiendo ?? (faltan.length === 1 ? 'ESCRIBIR EL VIDEO QUE FALTA' : `ESCRIBIR ${faltan.length} VIDEOS`)}
            busy={!!escribiendo}
            onPress={escribir}
          />
          <Nota>{escribiendo ? 'Cada uno toma cerca de medio minuto.' : 'Claude escribe el guion, las tomas y el carrusel. Tú los apruebas.'}</Nota>
        </>
      ))}
      {fallo && <Nota error>No se pudo escribir todo. Lo que alcanzó quedó guardado. Inténtalo otra vez.</Nota>}

      <Lista items={[
        { titulo: 'Preparar una mentoría', detalle: 'Elige a la persona y sale la sesión armada', onPress: () => ir('mentoria') },
        { titulo: 'La sesión del lunes', detalle: lunes ? `Te proponemos: ${lunes.topic.toLowerCase()}` : 'El guion completo, palabra por palabra', onPress: () => ir('lunes') },
        { titulo: 'Un anuncio', detalle: anuncio ? `Para ${PERFILES[perfilDe(anuncio.topic)]!.nombre.toLowerCase()}` : 'Textos, video, carrusel y correo', onPress: () => ir('anuncio') },
        {
          titulo: 'Videos en camino',
          detalle: piezas === 'cargando' ? 'Un momento…' : piezas === 'error' ? 'No cargó. Toca para intentar otra vez.' : enCamino(piezas) || 'Aquí ves cada video hasta que se publica',
          onPress: () => (piezas === 'error' ? releerPiezas() : ir('camino')),
        },
      ]} />
    </Paso>
  );
}

/** Un tema del podio. Cada punto es una persona que lo trajo. */
function Tema({ tema, lugar, onPress }: { tema: TemaHablado; lugar: number; onPress: () => void }) {
  const { isDesktop } = useBreakpoint();
  const size = (isDesktop ? [56, 42, 32] : [30, 25, 21])[lugar]!;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${lugar + 1}. ${tema.topic}. ${quienes(tema)}`}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [s.tema, (pressed || hovered) && { opacity: 0.8 }]}>
      <Text style={[s.temaNombre, { fontSize: size, lineHeight: Math.round(size * 1.12) }]}>{tema.topic}</Text>
      <View style={s.temaPie}>
        {tema.personas.slice(0, 12).map((p) => <View key={p} style={s.punto} />)}
        <Text style={s.temaQuienes}>{quienes(tema)}</Text>
      </View>
    </Pressable>
  );
}

// ─── Todo lo que se habló ────────────────────────────────────────────────────
export function TodoLoHablado({ inicial }: { inicial?: string }) {
  const router = useRouter();
  const [hablado, , releer] = useCarga(fetchLoHablado, 'contenido.todo');
  const [piezas] = useCarga(fetchPiezas, 'contenido.piezas');
  const [periodo, setPeriodo] = useState<Periodo>(PERIODOS.find((p) => p.id === inicial)?.id ?? 'semana');
  if (hablado === 'cargando') return <Cargando texto="Leyendo las mentorías…" />;
  if (hablado === 'error') {
    return (
      <Paso titulo="Todo lo que se habló.">
        <Nota error>No pudimos leer las mentorías. Revisa tu conexión.</Nota>
        <Discreto label="Intentar otra vez" onPress={releer} />
      </Paso>
    );
  }
  const c = conteoHablado(hablado.sesiones, periodo);
  const sinVideo = (t: SessionTopic) => listo(piezas) && !piezas.some((p) => p.tema === t);
  const abrir = (t: SessionTopic) => router.push(`${RUTA}?u=tema&i=${SESSION_TOPICS.indexOf(t)}` as never);
  const callados = c.temas.filter((t) => !t.mentorias);
  return (
    <Paso texto titulo={c.mentorias ? frase(c) : `Ninguna mentoría ${CUANDO[periodo]}.`} detalle={cambio(c.mentorias, c.antes, periodo) || null}>
      <Periodos valor={periodo} onChange={setPeriodo} />
      {c.mentorias > 0 && (
        <>
          <Nota>{`${plural(c.acuerdos, 'acuerdo', 'acuerdos')} y ${plural(c.preguntas, 'pregunta abierta', 'preguntas abiertas')}. Una mentoría puede tocar varios temas.`}</Nota>
          <Lista items={c.temas.filter((t) => t.mentorias).map((t) => ({
            key: t.topic,
            titulo: t.topic,
            detalle: [frase(t), cambio(t.mentorias, t.antes, periodo), sinVideo(t.topic) && 'Sin video.'].filter(Boolean).join(' '),
            onPress: () => abrir(t.topic),
          }))} />
          {c.sinTema > 0 && <Nota>{`${plural(c.sinTema, 'mentoría no tocó', 'mentorías no tocaron')} ninguno de los 12 temas.`}</Nota>}
        </>
      )}
      {c.mentorias > 0 && callados.length > 0 && (
        <Pliegue titulo={`${plural(callados.length, 'tema', 'temas')} sin salir ${CUANDO[periodo]}`}>
          <Lista items={callados.map((t) => ({ key: t.topic, titulo: t.topic, onPress: () => abrir(t.topic) }))} />
        </Pliegue>
      )}
    </Paso>
  );
}

// ─── Un tema ─────────────────────────────────────────────────────────────────
export function VerTema({ tema }: { tema: SessionTopic }) {
  const router = useRouter();
  const [hablado] = useCarga(fetchLoHablado, 'contenido.tema');
  const [piezas] = useCarga(fetchPiezas, 'contenido.piezas');
  const [estado, setEstado] = useState<'escribiendo' | 'fallo' | null>(null);
  const hoja = (u: 'preguntas' | 'lunes') => HOJAS[u].findIndex((h) => h.nombre === tema);

  const lo = listo(hablado) ? hablado : null;
  const ids = [...new Set((lo?.sesiones ?? []).filter((x) => x.key_topics?.includes(tema)).map((x) => x.user_id))];
  const conCuenta = ids.filter((id) => !id.startsWith('plaud:'));
  const sinCuenta = ids.filter((id) => id.startsWith('plaud:')).map((id) => lo?.nombres[id]).filter(Boolean);

  const escribir = async () => {
    if (!lo || !listo(piezas)) return;
    setEstado('escribiendo');
    try {
      const p = await crearPieza(tema, lo, piezas);
      router.push(`${RUTA}?u=pieza&id=${p.id}` as never);
      setEstado(null);
    } catch (e) {
      logSilentError('contenido.escribir', e);
      setEstado('fallo');
    }
  };

  return (
    <Paso titulo={`${tema}.`} detalle={lo ? cuantos(ids.map((user_id) => ({ user_id }))) : null}>
      <Boton
        label={estado === 'escribiendo' ? 'ESCRIBIENDO…' : 'ESCRIBIR UN VIDEO'}
        busy={estado === 'escribiendo'}
        disabled={!lo || !listo(piezas)}
        onPress={escribir}
      />
      {estado === 'fallo' && <Nota error>No se pudo escribir. Inténtalo otra vez.</Nota>}
      {(hablado === 'error' || piezas === 'error') && <Nota error>No cargó todo. Vuelve a entrar para escribir un video.</Nota>}
      <Lista items={[
        { titulo: 'Preguntas para una mentoría', onPress: () => router.push(`${RUTA}?u=preguntas&i=${hoja('preguntas')}` as never) },
        { titulo: 'El guion para el lunes', detalle: HOJAS.lunes[hoja('lunes')]?.enLista, onPress: () => router.push(`${RUTA}?u=lunes&i=${hoja('lunes')}` as never) },
        { titulo: 'Un anuncio', detalle: `Para ${PERFILES[perfilDe(tema)]!.nombre.toLowerCase()}`, onPress: () => router.push(`${RUTA}?u=anuncio&i=${perfilDe(tema)}` as never) },
      ]} />
      {lo && ids.length > 0 && (
        <Pliegue titulo="Cuánto se ha hablado">
          <Partes partes={[
            ...PERIODOS.map(({ id }) => {
              const t = conteoHablado(lo.sesiones, id).temas.find((x) => x.topic === tema)!;
              return [NOMBRE[id], t.mentorias ? `${frase(t)} ${cambio(t.mentorias, t.antes, id)}`.trim() : 'No ha salido.'] as const;
            }),
            ...(listo(piezas) ? [['Videos', plural(piezas.filter((p) => p.tema === tema).length, 'video', 'videos')] as const] : []),
          ]} />
        </Pliegue>
      )}
      {ids.length > 0 && (
        <Pliegue titulo="A quiénes les interesa">
          <Nota>Solo para el equipo. Cuando salga el video, mándaselo.</Nota>
          {conCuenta.length > 0 && <Lista items={conCuenta.map((id) => ({ key: id, titulo: lo?.nombres[id] || 'Cliente', onPress: () => router.push(`/admin/cliente/${id}` as never) }))} />}
          {sinCuenta.length > 0 && <Nota>{`Sin cuenta en la app: ${sinCuenta.join(', ')}.`}</Nota>}
        </Pliegue>
      )}
    </Paso>
  );
}

// ─── En camino ───────────────────────────────────────────────────────────────
export function Camino() {
  const router = useRouter();
  const completo = useFullPanel();
  const [piezas, , releer] = useCarga(fetchPiezas, 'contenido.piezas');
  if (piezas === 'cargando') return <Cargando />;
  const de = (e: Estado) => (listo(piezas) ? piezas.filter((p) => p.estado === e) : []);
  const renglones = (ps: Pieza[]) => ps.map((p) => ({ key: p.id, titulo: p.titulo, detalle: p.tema, onPress: () => router.push(`${RUTA}?u=pieza&id=${p.id}` as never) }));
  return (
    <Paso
      titulo="En camino."
      detalle="Cada video pasa por cinco pasos."
      pie={completo ? <Discreto label="Conectar con Claude" onPress={() => router.push(`${RUTA}?u=claude` as never)} /> : undefined}>
      {piezas === 'error' ? (
        <>
          <Nota error>No pudimos leer los videos. Revisa tu conexión.</Nota>
          <Discreto label="Intentar otra vez" onPress={releer} />
        </>
      ) : (
        <>
          <View style={s.ciclo}>
            {PASOS.map((p) => {
              const n = de(p.estado).length;
              return (
                <View key={p.estado} style={s.cicloPaso} accessible accessibilityLabel={`${p.nombre}: ${n}`}>
                  <Text style={[s.cicloN, n > 0 && { color: palette.goldText }]}>{n}</Text>
                  <Text style={s.cicloNombre}>{p.nombre}</Text>
                </View>
              );
            })}
          </View>
          {piezas.length === 0 && <Nota>Todavía no hay videos. Se escriben desde los temas de la portada.</Nota>}
          {PASOS.filter((p) => p.sigue && de(p.estado).length > 0).map((p) => (
            <Grupo key={p.estado} titulo={p.nombre} explica={p.explica}><Lista items={renglones(de(p.estado))} /></Grupo>
          ))}
          {de('publicada').length > 0 && <Pliegue titulo={`Publicadas (${de('publicada').length})`}><Lista items={renglones(de('publicada'))} /></Pliegue>}
        </>
      )}
    </Paso>
  );
}

const Grupo = ({ titulo, explica, children }: { titulo: string; explica: string; children: ReactNode }) => (
  <View style={s.grupo}>
    <Text accessibilityRole="header" style={s.grupoTitulo}>{titulo}</Text>
    <Text style={s.grupoExplica}>{explica}</Text>
    {children}
  </View>
);

// ─── Una pieza ───────────────────────────────────────────────────────────────
export function VerPieza({ id }: { id: string }) {
  const router = useRouter();
  const [piezas, setPiezas, releer] = useCarga(fetchPiezas, 'contenido.pieza');
  const [enlace, setEnlace] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  if (piezas === 'cargando') return <Cargando />;
  const p = listo(piezas) ? piezas.find((x) => x.id === id) : undefined;
  const paso = p && pasoDe(p.estado);
  if (!p || !paso || !listo(piezas)) {
    return (
      <Paso titulo={piezas === 'error' ? 'No cargó.' : 'Ese video ya no está.'}>
        {piezas === 'error' && <Discreto label="Intentar otra vez" onPress={releer} />}
      </Paso>
    );
  }

  const mover = async (estado: Estado) => {
    if (estado === paso.sigue && paso.pide && !esEnlace(enlace)) { setError('Pega un enlace que empiece por https://'); return; }
    setOcupado(true);
    setError('');
    try {
      const nueva = await moverPieza(p, estado, estado === paso.sigue && paso.pide ? { [paso.pide.campo]: enlace.trim() } : {});
      setEnlace('');
      if (estado === 'descartada') router.replace(`${RUTA}?u=camino` as never);
      else setPiezas(piezas.map((x) => (x.id === nueva.id ? nueva : x)));
    } catch (e) {
      logSilentError('contenido.mover', e);
      setError('No se guardó. Puede que alguien del equipo ya la haya movido: vuelve a entrar.');
    }
    setOcupado(false);
  };

  const tomas = (
    <Partes partes={GRUPOS_TOMA.flatMap((g) => {
      const ts = p.tomas.filter((t) => t.camara === g.camara);
      return ts.length ? [[g.titulo, ts.map((t) => `${t.que}\n${comoToma(t)}`).join('\n\n')] as const] : [];
    })} />
  );
  const enlaces = ([['Ver el video', p.enlace], ['Ver lo grabado', p.material], ['Ver las tomas de Claude', p.tomas_ia]] as const).filter(([, url]) => !!url);
  const grabando = p.estado === 'por_grabar';
  return (
    <Paso
      texto
      titulo={p.titulo}
      detalle={`${paso.nombre}. ${paso.explica}`}
      pie={(
        <>
          <Llevar label={Platform.OS === 'web' ? 'Copiar todo' : 'Compartir todo'} texto={textoDePieza(p)} />
          {paso.sigue && <Discreto label="Descartar" peligro disabled={ocupado} onPress={() => mover('descartada')} />}
        </>
      )}>
      {enlaces.map(([label, url]) => <Discreto key={label} label={label} onPress={() => { Linking.openURL(url!).catch(() => setError('No se pudo abrir el enlace.')); }} />)}
      {!!paso.pide && <Campo label={paso.pide.label} value={enlace} onChangeText={setEnlace} autoCapitalize="none" autoCorrect={false} inputMode="url" placeholder="https://" placeholderTextColor={palette.smoke} />}
      {!!paso.boton && <Boton label={paso.boton} busy={ocupado} onPress={() => mover(paso.sigue!)} />}
      {!!error && <Nota error>{error}</Nota>}
      {!!p.nota && <Nota>{`Nota de Claude: ${p.nota}`}</Nota>}
      <Partes voz partes={p.guion.map((g) => [g.segundos, g.pantalla ? `${g.voz}\n\nEn pantalla: ${g.pantalla}` : g.voz] as const)} />
      {/* Al grabar, las tomas son lo que se necesita a la mano. */}
      <Pliegue key={p.estado} titulo={resumenTomas(p.tomas)} abierto={grabando}>{tomas}</Pliegue>
      {p.carrusel.length > 0 && <Pliegue titulo="El carrusel"><Partes partes={p.carrusel.map((c, n) => [`Lámina ${n + 1}`, c] as const)} /></Pliegue>}
      {!!p.texto && <Pliegue titulo="El texto para publicar" abierto={p.estado === 'por_publicar'}><Partes partes={[['Instagram', p.texto]]} /></Pliegue>}
    </Paso>
  );
}

// ─── Conectar con Claude ─────────────────────────────────────────────────────
export function ConectarClaude() {
  // Se lee al entrar: copiar tiene que ser inmediato, Safari no deja copiar después de esperar.
  const [comando, setComando, releer] = useCarga(comandoClaude, 'contenido.claude');
  const [aviso, setAviso] = useState<'copiado' | 'no' | 'nueva' | null>(null);
  const cambiar = async () => {
    setComando('cargando');
    try {
      setComando(await comandoClaude(true));
      setAviso('nueva');
    } catch (e) {
      logSilentError('contenido.claude', e);
      setComando('error');
    }
  };
  return (
    <Paso
      titulo="Conecta a Claude."
      detalle="Lee los videos aprobados, hace las tomas que le tocan y arma el video. Tú lo revisas y lo publicas."
      pie={<Discreto label="Cambiar la clave y desconectar la anterior" peligro disabled={!listo(comando)} onPress={cambiar} />}>
      <Boton
        label={aviso === 'copiado' ? 'COPIADO' : 'COPIAR LA CONEXIÓN'}
        busy={comando === 'cargando'}
        disabled={comando === 'error'}
        onPress={async () => { if (listo(comando)) setAviso((await llevar(comando)) ? 'copiado' : 'no'); }}
      />
      {comando === 'error' && (
        <>
          <Nota error>No pudimos leer la conexión.</Nota>
          <Discreto label="Intentar otra vez" onPress={releer} />
        </>
      )}
      {aviso === 'nueva' && <Nota>La clave anterior ya no sirve. Copia esta en cada computador que use Claude.</Nota>}
      {aviso === 'no' && <Nota error>No se pudo copiar. Inténtalo otra vez.</Nota>}
      <Partes partes={[
        ['Una sola vez', 'Pega lo que copiaste en PowerShell, en el computador donde usas Claude Code. Es una clave: no la mandes por chat.'],
        ['Cada vez que apruebes videos', 'Abre Claude Code en el proyecto de Polaris y escribe /contenido.'],
        ['Qué ve Claude', 'Solo los videos aprobados. Nunca clientes, nombres ni grabaciones de mentorías. No aprueba ni publica.'],
      ]} />
    </Paso>
  );
}

const s = StyleSheet.create({
  periodos: { flexDirection: 'row', gap: 24, marginTop: spacing.lg, marginBottom: spacing.sm },
  periodo: { minHeight: 44, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  periodoOn: { borderBottomColor: palette.gold },
  periodoText: { fontFamily: Fonts.sans, fontSize: 19, color: palette.ash },
  periodoTextOn: { color: palette.ivory },
  tema: { paddingVertical: 14, gap: 8, alignSelf: 'stretch' },
  temaNombre: { fontFamily: Fonts.displayRegular, fontWeight: '400', letterSpacing: -0.6, color: palette.ivory },
  temaPie: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 },
  punto: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.gold },
  temaQuienes: { marginLeft: 5, fontFamily: Fonts.sans, fontSize: 15, lineHeight: 21, color: palette.ash },
  ciclo: { flexDirection: 'row', marginTop: 28, gap: 4, borderTopWidth: 1, borderTopColor: palette.line, paddingTop: 16 },
  cicloPaso: { flex: 1, gap: 4 },
  cicloN: { fontFamily: Fonts.displayRegular, fontWeight: '400', fontSize: 28, lineHeight: 34, color: palette.smoke, fontVariant: ['tabular-nums'] },
  cicloNombre: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 17, color: palette.ash },
  grupo: { marginTop: 40 },
  grupoTitulo: { fontFamily: Fonts.sansBold, fontWeight: '700', fontSize: 19, lineHeight: 26, color: palette.ivory },
  grupoExplica: { fontFamily: Fonts.sans, fontSize: 17, lineHeight: 24, color: palette.ash, marginBottom: -12 },
});
