/** Las tres vistas del tablero de ventas. Las cuentas viven en lib/admin/ventasLogic.ts. */
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { createElement, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Boton, Campo, Discreto, Nota, Pliegue } from '@/components/admin/paso';
import { Fonts, palette, spacing } from '@/constants/theme';
import { alpha } from '@/constants/themeColors';
import { useFullPanel } from '@/hooks/use-admin-role';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { anotarIntento, armarCuotas, asignarCloser, cerrarLlamada, deshacerLlamada, fetchClosers, marcarCobrada, type CloserFila } from '@/lib/admin/ventas';
import {
  abierta, ASISTIO, CIERRE_VACIO, cobros, cuotasDe, esFecha, cuando, cuandoLlamar, enPeriodo, estadoDe, faltaEnCierre, fechasDe, intentosDe, llamadasCsv,
  llamadasDe, monto, MOTIVOS, pct as tasaTexto, PERIODOS, POCOS, QUE_PASO, RESULTADOS, resumen, sumar, tasas, usd,
  type Cierre, type Cobro, type Cuales, type Intento, type Llamada, type Periodo, type Suma, type Ventas,
} from '@/lib/admin/ventasLogic';
import { generateUUID } from '@/lib/analytics';
import { logSilentError } from '@/lib/observability';
import { localDateKey } from '@/lib/utils';

export type Vista = 'guia' | 'resumen' | 'llamadas' | 'llamada' | 'cobros' | 'contratos';
const VISTAS: [Vista, string][] = [['resumen', 'Resumen'], ['llamadas', 'Llamadas'], ['llamada', 'Cerrar llamada'], ['cobros', 'Cobros'], ['contratos', 'Contratos'], ['guia', 'Qué decir']];
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
export const fechaCorta = (f: string | null) => (f ? f.split('-').reverse().join('/') : 'sin fecha');

export function Marco({ vista, ir, volver, children }: {
  vista: Vista; ir: (v: Vista) => void; volver?: () => void; children: ReactNode;
}) {
  const { isDesktop, isMobile } = useBreakpoint();
  const scroll = useRef<ScrollView>(null);
  useEffect(() => { scroll.current?.scrollTo?.({ y: 0, animated: false }); }, [vista]);
  return (
    <ScrollView ref={scroll} style={s.root} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={[s.franja, isDesktop && s.franjaDesk, s.cabeza]}>
        <View style={s.inner}>
          {volver && (
            <Pressable onPress={volver} accessibilityRole="button" accessibilityLabel="Volver a Negocio" style={s.volver}>
              <MaterialIcons name="arrow-back" size={18} color={palette.ash} />
              <Text style={s.gris}>Negocio</Text>
            </Pressable>
          )}
          <View style={[s.tabs, isMobile && s.tabsMovil]} accessibilityRole="tablist">
            {VISTAS.map(([k, t]) => (
              <Pressable key={k} onPress={() => ir(k)} accessibilityRole="tab" accessibilityState={{ selected: k === vista }}
                accessibilityLabel={t} style={[s.tab, k === vista && s.tabOn]}>
                <Text style={[s.gris, isMobile && s.tabTextoMovil, k === vista && s.tabTextoOn]}>{isMobile && k === 'llamada' ? 'Cerrar' : isMobile && k === 'guia' ? 'Guía' : t}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
      {children}
    </ScrollView>
  );
}

export function Franja({ oro = false, children }: { oro?: boolean; children: ReactNode }) {
  const { isDesktop } = useBreakpoint();
  return <View style={[s.franja, isDesktop && s.franjaDesk, s.aire, oro && s.oro]}><View style={s.inner}>{children}</View></View>;
}

export function Titulo({ children, tinta = false }: { children: ReactNode; tinta?: boolean }) {
  const { isDesktop } = useBreakpoint();
  return (
    <Text accessibilityRole="header" style={[s.h1, isDesktop && s.h1Desk, tinta && s.tinta]}>{children}</Text>
  );
}

/** Un total y, si está incompleto, cuántas llamadas le faltan. */
function Total({ titulo, suma }: { titulo: string; suma: Suma }) {
  const { isDesktop } = useBreakpoint();
  return (
    <View style={s.total}>
      <Text style={s.gris}>{titulo}</Text>
      <Text style={[s.grande, isDesktop && s.grandeDesk, suma.valor === null && s.apagado]}>{usd(suma.valor)}</Text>
      {suma.valor !== null && suma.sinDato > 0 && <Text style={s.chico}>{plural(suma.sinDato, 'llamada', 'llamadas')} sin dato</Text>}
    </View>
  );
}

function Celda({ suma }: { suma: Suma }) {
  return (
    <View style={s.celda}>
      <Text style={[s.num, suma.valor === null && s.apagado]}>{monto(suma.valor)}</Text>
      {suma.valor !== null && suma.sinDato > 0 && <Text style={[s.chico, s.der]}>{suma.sinDato} sin dato</Text>}
    </View>
  );
}

export function Resumen({ ventas: todo }: { ventas: Ventas }) {
  const { isDesktop, isMobile } = useBreakpoint();
  const panel = useFullPanel();
  const [periodo, setPeriodo] = useState<Periodo>('todo');
  const [otras, setOtras] = useState({ desde: '', hasta: '' });
  const { ventas, sinFecha } = useMemo(() => {
    const [desde, hasta] = periodo === 'otro' ? [otras.desde, otras.hasta].map((f) => (esFecha(f) ? f : null)) : fechasDe(periodo, localDateKey(new Date()));
    return enPeriodo(todo, desde ?? null, hasta ?? null);
  }, [todo, periodo, otras]);
  const r = useMemo(() => resumen(ventas), [ventas]);
  const total = ventas.llamadas.length;
  const sinResultado = r.embudo[3]!.sinDato;
  const pct = (n: number) => `${total ? (n / total) * 100 : 0}%` as const;
  const contactos = r.contactos.valor === null ? 'Contactos: sin dato.' : `Salieron de ${plural(r.contactos.valor, 'contacto', 'contactos')}${r.contactos.sinDato ? `, sin contar ${plural(r.contactos.sinDato, 'campaña', 'campañas')} sin dato` : ''}.`;
  const pagado = r.vendido.valor && r.cobrado.valor !== null ? Math.min(100, (r.cobrado.valor / r.vendido.valor) * 100) : null;
  const mayor = r.motivos[0]?.n ?? 1;

  return (
    <>
      {todo.llamadas.length > 0 && (
        <View style={[s.franja, isDesktop && s.franjaDesk]}>
          <View style={[s.inner, s.periodo]}>
            <Opciones titulo="Llamadas de" opciones={PERIODOS} valor={periodo} elegir={setPeriodo} />
            {periodo === 'otro' && (
              <View style={[s.trio, s.form, isMobile && s.columna]}>
                <View style={s.total}><Fecha label="Desde" value={otras.desde} onChange={(desde) => setOtras((x) => ({ ...x, desde }))} /></View>
                <View style={s.total}><Fecha label="Hasta" value={otras.hasta} onChange={(hasta) => setOtras((x) => ({ ...x, hasta }))} /></View>
              </View>
            )}
            {sinFecha > 0 && <Text style={s.chico}>{plural(sinFecha, 'llamada', 'llamadas')} sin fecha no {sinFecha === 1 ? 'entra' : 'entran'} aquí.</Text>}
          </View>
        </View>
      )}
      <Franja oro>
        <Titulo tinta>
          {total === 0 ? (todo.llamadas.length ? 'No hay llamadas en esas fechas.' : 'Todavía no hay llamadas anotadas.')
            : `${plural(total, 'llamada', 'llamadas')}, ${r.ventas === 0 && sinResultado > 0 ? 'ventas sin dato' : `${plural(r.ventas, 'venta', 'ventas')}, ${usd(r.vendido.valor).replace(' ', '\u00a0')}`}.`}
        </Titulo>
        <Text style={s.sub}>
          {total === 0 ? (todo.llamadas.length ? 'Elige otro periodo.' : panel ? 'Aparecen aquí cuando el equipo cierre la primera.' : 'Cuando cuelgues la primera, anótala en «Cerrar llamada».')
            : `${panel ? contactos : 'Son solo tus llamadas.'}${r.sinAsistencia ? ` En ${plural(r.sinAsistencia, 'llamada', 'llamadas')} falta anotar si la persona asistió.` : ''}`}
        </Text>
        {total > 0 && (
          <View style={s.embudo}>
            {r.embudo.map((e) => {
              const nada = e.n === 0 && e.sinDato > 0;
              return (
                <View key={e.titulo} style={s.paso} accessible
                  accessibilityLabel={`${e.titulo}: ${nada ? 'sin dato' : e.n}${!nada && e.sinDato ? `, ${e.sinDato} sin dato` : ''}`}>
                  <View style={isMobile ? s.pasoTituloMovil : s.pasoTitulo}>
                    <Text style={s.pasoTexto}>{e.titulo}</Text>
                    {e.sinDato > 0 && <Text style={s.pasoSin}>{e.sinDato} sin dato</Text>}
                  </View>
                  <View style={s.barra}>
                    {!nada && <View style={[s.barraLlena, { width: pct(e.n) }]}><Text style={s.barraNum}>{e.n}</Text></View>}
                    {e.sinDato > 0 && <View style={[s.barraSin, { width: pct(e.sinDato) }]} />}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </Franja>

      <Franja>
        <Text accessibilityRole="header" style={s.h2}>Dinero</Text>
        <View style={[s.trio, isMobile && s.columna]}>
          <Total titulo="Vendido" suma={r.vendido} />
          <Total titulo="Cobrado" suma={r.cobrado} />
          <Total titulo="Por cobrar" suma={r.porCobrar} />
        </View>
        {pagado !== null && (
          <View style={s.pago} accessible accessibilityLabel={`Cobrado: ${Math.round(pagado)} por ciento de lo vendido`}>
            <View style={[s.pagoLleno, { width: `${pagado}%` }]} />
          </View>
        )}

        {total > 0 && (
          <View style={[s.dos, s.junto]}>
            <Text accessibilityRole="header" style={s.h2}>Qué tan bien va la venta</Text>
            <View style={[s.trio, isMobile && s.columna]}>
              {tasas(ventas).map((t) => (
                <View key={t.titulo} style={s.total}>
                  <Text style={s.gris}>{t.titulo}</Text>
                  <Text style={[s.tasa, (t.min === null || t.casos < POCOS) && s.apagado]}>{tasaTexto(t)}</Text>
                  <Text style={s.chico}>{t.explica}{t.casos > 0 && t.casos < POCOS ? ` Son solo ${plural(t.casos, 'caso', 'casos')}: todavía no dice mucho.` : ''}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        <View style={[s.dos, isDesktop && s.dosDesk]}>
          {panel && <View style={isDesktop && s.tres5}>
            <Text accessibilityRole="header" style={s.h2}>Qué campaña trajo la plata</Text>
            {r.campanas.length === 0 ? <Nota>Todavía no hay campañas anotadas.</Nota> : (
              <View style={s.tabla}>
                <View style={s.fila}>
                  <Text style={[s.chico, s.nombre]}>Campaña</Text>
                  {!isMobile && <Text style={[s.chico, s.celda, s.der]}>Invertido</Text>}
                  <Text style={[s.chico, s.celda, s.der]}>Llamadas</Text>
                  <Text style={[s.chico, s.celda, s.der]}>Vendido</Text>
                  <Text style={[s.chico, s.celda, s.der]}>Cobrado</Text>
                </View>
                {r.campanas.map((c) => (
                  <View key={c.id || 'sin'} style={[s.fila, s.filaLinea]}>
                    <Text style={[s.texto, s.nombre]}>{c.nombre}</Text>
                    {!isMobile && <Celda suma={{ valor: c.inversion, sinDato: 0 }} />}
                    <Celda suma={{ valor: c.llamadas, sinDato: 0 }} />
                    <Celda suma={c.vendido} />
                    <Celda suma={c.cobrado} />
                  </View>
                ))}
                <Text style={[s.chico, s.pieTabla]}>Valores en USD.</Text>
              </View>
            )}
          </View>}
          <View style={isDesktop && s.dos5}>
            <Text accessibilityRole="header" style={s.h2}>Por qué no compraron</Text>
            {r.motivos.length === 0 && r.sinMotivo === 0 && (
              <Nota>Todavía no hay motivos anotados. Aparecen aquí cuando el equipo cierre cada llamada con las cuatro preguntas.</Nota>
            )}
            <View style={s.motivos}>
              {r.motivos.map((m) => (
                <View key={m.titulo}>
                  <View style={s.motivo}><Text style={s.texto}>{m.titulo}</Text><Text style={s.fuerte}>{m.n}</Text></View>
                  <View style={[s.motivoBarra, { width: `${(m.n / mayor) * 100}%` }]} />
                </View>
              ))}
              {r.sinMotivo > 0 && <Text style={s.gris}>{plural(r.sinMotivo, 'llamada', 'llamadas')} sin motivo anotado.</Text>}
            </View>
          </View>
        </View>
        {panel && <Pliegue titulo="De dónde sale cada dato">
          <Text style={s.gris}>
            Asistencia, oferta, resultado, motivo y cuotas: las cuatro preguntas de Cerrar llamada.{'\n'}
            Campañas, inversión, contactos y llamadas agendadas: se cargan aparte.{'\n'}
            Una venta cuenta en la fecha de su llamada. La inversión es de toda la campaña, por eso en un periodo sale sin dato.{'\n'}
            Este tablero no se conecta con Go High Level.
          </Text>
        </Pliegue>}
      </Franja>
    </>
  );
}

export function Opciones<T extends string>({ titulo, opciones, valor, elegir }: {
  titulo: string; opciones: [T, string][]; valor: T | null; elegir: (v: T) => void;
}) {
  return (
    <View style={s.pregunta} accessibilityRole="radiogroup" accessibilityLabel={titulo}>
      <Text style={s.preguntaTexto}>{titulo}</Text>
      <View style={s.opciones}>
        {opciones.map(([k, t]) => {
          const on = k === valor;
          return (
            <Pressable key={k} onPress={() => elegir(k)} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on}
              accessibilityLabel={t} style={[s.opcion, on && s.opcionOn]}>
              <Text style={[s.texto, on && s.opcionTextoOn]}>{t}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Calendario del navegador en web. ponytail: en el teléfono nativo se escribe; selector propio si el equipo lo usa ahí. */
export function Fecha({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  if (Platform.OS !== 'web') {
    return <Campo label={label} value={value} onChangeText={onChange} placeholder="AAAA-MM-DD" keyboardType="numbers-and-punctuation" />;
  }
  return (
    <View style={s.fecha}>
      <Text style={s.gris}>{label}</Text>
      {createElement('input', {
        type: 'date', value, 'aria-label': label,
        onChange: (e: { target: { value: string } }) => onChange(e.target.value),
        style: {
          marginTop: 8, minHeight: 52, width: '100%', boxSizing: 'border-box', padding: '0 14px', borderRadius: 10,
          border: `1px solid ${palette.smoke}`, background: palette.black, color: palette.ivory, font: `17px ${Fonts.sans}`,
        },
      })}
    </View>
  );
}

const CUALES: [Cuales, string][] = [['volver', 'Volver a llamar'], ['anotar', 'Por anotar'], ['proximas', 'Próximas'], ['todas', 'Todas']];
const VACIO: Record<Cuales, string> = {
  volver: 'Nadie quedó pendiente de otra llamada.', anotar: 'No falta anotar ninguna llamada.',
  proximas: 'No hay llamadas agendadas de aquí en adelante.', todas: 'Todavía no hay llamadas anotadas.',
};

/** Todas las llamadas; primero, a quién hay que volver a llamar. */
/** Solo panel completo: de quién es cada llamada. El closer la ve en cuanto se la pasan. */
function DeQuien({ llamada, closers, recargar }: { llamada: Llamada; closers: CloserFila[]; recargar: () => Promise<void> }) {
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState('');
  const pasar = async (id: string) => {
    setAviso('');
    try { await asignarCloser(llamada.id, id === NADIE ? null : id); setAbierto(false); await recargar(); }
    catch (e) { logSilentError('admin.tablero.asignar', e); setAviso('No se guardó. Inténtalo de nuevo.'); }
  };
  const de = closers.find((c) => c.user_id === llamada.closer_id)?.nombre;
  if (!abierto) return <Discreto label={de ? `La atiende ${de}` : 'Pasar a un closer'} onPress={() => setAbierto(true)} />;
  return (
    <View style={s.form}>
      <Opciones titulo="¿Quién la atiende?" valor={llamada.closer_id ?? NADIE} elegir={pasar}
        opciones={[...closers.filter((c) => c.activo || c.user_id === llamada.closer_id).map((c): [string, string] => [c.user_id, c.nombre]), [NADIE, 'Nadie todavía']]} />
      {!!aviso && <View accessibilityRole="alert"><Nota error>{aviso}</Nota></View>}
    </View>
  );
}

export function Llamadas({ ventas, cerrar, recargar }: { ventas: Ventas; cerrar: (id: string) => void; recargar: () => Promise<void> }) {
  const panel = useFullPanel();
  const [closers, setClosers] = useState<CloserFila[]>([]);
  useEffect(() => { if (panel) fetchClosers().then(setClosers, (e) => logSilentError('admin.tablero.closers', e)); }, [panel]);
  const hoy = localDateKey(new Date());
  const listas = useMemo(() => llamadasDe(ventas, hoy), [ventas, hoy]);
  const [cuales, setCuales] = useState<Cuales>('volver');
  const n = listas.volver.length;
  const descargar = () => {
    const url = URL.createObjectURL(new Blob([llamadasCsv(ventas)], { type: 'text/csv;charset=utf-8' }));
    Object.assign(document.createElement('a'), { href: url, download: `llamadas-${hoy}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <Franja>
      <Titulo>{n === 0 ? 'Nadie pendiente de volver a llamar' : `${plural(n, 'persona', 'personas')} por volver a llamar`}</Titulo>
      <Opciones titulo="¿Cuáles quieres ver?" valor={cuales} elegir={setCuales}
        opciones={CUALES.map(([k, t]): [Cuales, string] => [k, `${t} (${listas[k].length})`])} />
      <View style={s.cobros}>
        {listas[cuales].length === 0 && <Nota>{VACIO[cuales]}</Nota>}
        {listas[cuales].map((l) => (
          <View key={l.id} style={s.cobro}>
            <View style={s.cobroFila}>
              <Text style={[s.fuerte, s.crece]}>{l.cliente?.trim() || 'Persona sin nombre'}</Text>
              {l.resultado === 'cerro' && <Text style={s.cobroMonto}>{usd(l.vendido)}</Text>}
            </View>
            <View style={s.cobroFila}>
              <Text style={[s.gris, s.crece]}>
                {[estadoDe(l), l.fecha ? `llamada del ${fechaCorta(l.fecha)}` : 'sin fecha', ventas.campanas.find((c) => c.id === l.campana_id)?.nombre].filter(Boolean).join(' · ')}
              </Text>
              {abierta(l) && <Text style={[s.chico, !!l.seguimiento && l.seguimiento < hoy && s.vencida]}>{cuandoLlamar(l.seguimiento, hoy)}</Text>}
            </View>
            {closers.length > 0 && <DeQuien llamada={l} closers={closers} recargar={recargar} />}
            {(abierta(l) || l.asistio === null) && (
              <View style={s.acciones}><Discreto label={abierta(l) ? 'Anotar la nueva llamada' : 'Anotar cómo terminó'} onPress={() => cerrar(l.id)} /></View>
            )}
          </View>
        ))}
      </View>
      {Platform.OS === 'web' && ventas.llamadas.length > 0 && <Discreto label="Descargar todas para Excel" onPress={descargar} />}
    </Franja>
  );
}

const NADIE = 'nadie';
const NUEVA = 'nueva';
const SIN_CAMPANA = 'sin';

export function CerrarLlamada({ ventas, elegida, recargar, verContrato }: {
  /** La que se escogió en Llamadas. Objeto nuevo cada vez, para poder escoger la misma dos veces. */
  elegida: { id: string } | null;
  ventas: Ventas; recargar: () => Promise<void>; verContrato: (venta: string) => void;
}) {
  const { state } = useLifeFlow();
  const yo = state.profile?.name?.trim() ?? '';
  const [c, setC] = useState<Cierre>(CIERRE_VACIO);
  const [agendada, setAgendada] = useState<string>(NUEVA);
  const [campana, setCampana] = useState<string>(SIN_CAMPANA);
  const [cliente, setCliente] = useState('');
  const [programa, setPrograma] = useState<string | null>(null);
  const [responsable, setResponsable] = useState(yo);
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [hecha, setHecha] = useState<{ id: string; antes: Llamada | null; vendida: boolean } | null>(null);
  // El mismo id hasta que se guarde: si se cae la red y se repite, no queda doble.
  const idNueva = useRef(generateUUID());

  const pendientes = ventas.llamadas.filter((l) => l.asistio === null || abierta(l));
  const programas = ventas.programas.filter((p) => p.activo);
  const nombreDe = (id: string | null) => ventas.campanas.find((x) => x.id === id)?.nombre;
  const poner = (x: Partial<Cierre>) => { setC((v) => ({ ...v, ...x })); setAviso(''); };
  const elegirAgendada = (id: string) => {
    const l = pendientes.find((x) => x.id === id);
    setAgendada(id); setCampana(l?.campana_id ?? SIN_CAMPANA); setCliente(l?.cliente ?? ''); setAviso('');
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al escoger otra: recargar no debe pisar lo escrito
  useEffect(() => { if (elegida) { setC(CIERRE_VACIO); setHecha(null); elegirAgendada(elegida.id); } }, [elegida]);

  const guardar = async () => {
    const falta = faltaEnCierre(c);
    if (falta) { setAviso(falta); return; }
    const antes = pendientes.find((l) => l.id === agendada) ?? null;
    const id = antes?.id ?? idNueva.current;
    setOcupado(true); setAviso(''); setHecha(null);
    try {
      await cerrarLlamada(id, c, { campana: campana === SIN_CAMPANA ? null : campana, cliente, responsable, programa });
    } catch (e) {
      logSilentError('admin.tablero.cerrar', e);
      setAviso('No se guardó. Tus respuestas siguen aquí: inténtalo de nuevo.');
      setOcupado(false);
      return;
    }
    idNueva.current = generateUUID();
    setC(CIERRE_VACIO); setAgendada(NUEVA); setCampana(SIN_CAMPANA); setCliente(''); setResponsable(yo); setPrograma(null);
    setHecha({ id, antes, vendida: c.resultado === 'cerro' && c.asistio === 'si' });
    await recargar();
    setOcupado(false);
  };
  const deshacer = async () => {
    if (!hecha) return;
    setOcupado(true); setAviso('');
    try {
      await deshacerLlamada(hecha.id, hecha.antes);
      setHecha(null);
      await recargar();
    } catch (e) {
      logSilentError('admin.tablero.deshacer', e);
      setAviso('No se pudo deshacer: la llamada sigue guardada. Si ya tiene contrato o cuotas cobradas, eso va primero.');
    }
    setOcupado(false);
  };

  const asistio = c.asistio === 'si';
  const r = asistio ? c.resultado : null;
  return (
    <Franja>
      <Titulo>Cuatro preguntas al colgar</Titulo>
      <Text style={[s.gris, s.bajoTitulo]}>Con estas respuestas se llena el tablero. Las cuentas salen solas.</Text>
      <View style={s.form}>
        {pendientes.length > 0 && (
          <Opciones titulo="¿Cuál llamada?" valor={agendada} elegir={elegirAgendada} opciones={[
            [NUEVA, 'Una nueva'],
            ...pendientes.map((l): [string, string] => [l.id, [l.cliente?.trim() || nombreDe(l.campana_id) || 'Agendada', fechaCorta(l.fecha)].join(' · ')]),
          ]} />
        )}
        <Opciones titulo="¿La persona asistió?" opciones={ASISTIO} valor={c.asistio} elegir={(asistio) => poner({ asistio })} />
        {asistio && (
          <>
            <Opciones titulo="¿Le hiciste una oferta?" opciones={[['si', 'Sí'], ['no', 'No']]}
              valor={c.oferta === null ? null : c.oferta ? 'si' : 'no'} elegir={(o) => poner({ oferta: o === 'si' })} />
            <Opciones titulo="¿Cómo terminó?" opciones={RESULTADOS} valor={c.resultado} elegir={(resultado) => poner({ resultado })} />
          </>
        )}
        {r === 'no' && <Opciones titulo="¿Por qué no compró?" opciones={MOTIVOS} valor={c.motivo} elegir={(motivo) => poner({ motivo })} />}
        {r === 'cerro' && (
          <View>
            {programas.length > 0 && (
              <Opciones titulo="¿Qué programa?" valor={programa} opciones={programas.map((p): [string, string] => [p.id, p.nombre])}
                elegir={(id) => {
                  setPrograma(id);
                  // Trae el precio de lista solo si la persona no escribió otro.
                  const precio = programas.find((p) => p.id === id)?.precio, antes = programas.find((p) => p.id === programa)?.precio;
                  if (precio && (!c.vendido || c.vendido === monto(antes ?? null))) poner({ vendido: monto(precio) });
                }} />
            )}
            <Campo label="Valor vendido (USD)" value={c.vendido} onChangeText={(vendido) => poner({ vendido })} inputMode="decimal" />
            <Campo label="Pagó hoy (USD)" value={c.pagado} onChangeText={(pagado) => poner({ pagado })} inputMode="decimal" />
            <Fecha label="Fecha de la próxima cuota" value={c.vence} onChange={(vence) => poner({ vence })} />
            <Campo label="¿En cuántas cuotas paga el resto?" value={c.cuotas} onChangeText={(cuotas) => poner({ cuotas })} inputMode="numeric"
              ayuda="Una por mes, desde esa fecha." />
            <Campo label="Responsable de cobrarla (opcional)" value={responsable} onChangeText={setResponsable} />
          </View>
        )}
        {r === 'seg' && <Fecha label="Fecha del seguimiento" value={c.seguimiento} onChange={(seguimiento) => poner({ seguimiento })} />}
        <Campo label="Nombre del cliente (opcional)" value={cliente} onChangeText={setCliente} ayuda="Sirve para Cobros y para el contrato." />
        <Opciones titulo="Campaña de origen" valor={campana} elegir={setCampana}
          opciones={[...ventas.campanas.map((x): [string, string] => [x.id, x.nombre]), [SIN_CAMPANA, 'No sé']]} />
        {!!aviso && <View accessibilityRole="alert"><Nota error>{aviso}</Nota></View>}
        <Boton label={ocupado ? 'UN MOMENTO…' : 'GUARDAR LLAMADA'} busy={ocupado} onPress={guardar} />
        {hecha && (
          <View style={s.listo} accessibilityLiveRegion="polite">
            <Text style={s.texto}>Llamada guardada.</Text>
            {hecha.vendida && <Discreto label="Ver contrato" onPress={() => verContrato(hecha.id)} disabled={ocupado} />}
            <Discreto label="Deshacer" onPress={deshacer} disabled={ocupado} />
          </View>
        )}
      </View>
    </Franja>
  );
}

export function Cobros({ ventas, recargar }: { ventas: Ventas; recargar: () => Promise<void> }) {
  // Un closer ve quién le debe a la empresa; confirmar el dinero es del panel completo.
  const panel = useFullPanel();
  const lista = useMemo(() => cobros(ventas, localDateKey(new Date())), [ventas]);
  const vencidas = lista.filter((x) => x.dias !== null && x.dias < 0);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [hecha, setHecha] = useState<Cobro | null>(null);
  const [intentando, setIntentando] = useState<string | null>(null);
  const [anotado, setAnotado] = useState<Cobro | null>(null);
  const [aviso, setAviso] = useState('');
  const [plan, setPlan] = useState<{ id: string; vence: string; cuotas: string } | null>(null);

  const armar = async (x: Cobro) => {
    const n = cuotasDe(plan!);
    if (!esFecha(plan!.vence)) { setAviso('Pon la fecha de la próxima cuota.'); return; }
    if (!n) { setAviso('Escribe en cuántas cuotas paga el resto, de 1 a 24.'); return; }
    setOcupado(x.id); setAviso('');
    try {
      await armarCuotas(x.venta, plan!.vence, n, x.responsable);
      setPlan(null); setHecha(null);
      await recargar();
    } catch (e) {
      logSilentError('admin.tablero.cuotas', e);
      setAviso('No se guardaron las fechas. Inténtalo de nuevo.');
    }
    setOcupado(null);
  };

  const intento = async (x: Cobro, antes: number, nuevo: Intento, deshecho = false) => {
    setOcupado(x.id); setAviso('');
    try {
      await anotarIntento(x.id, antes, nuevo);
      setIntentando(null); setHecha(null); setAnotado(deshecho ? null : x);
    } catch (e) {
      logSilentError('admin.tablero.intento', e);
      setAviso('No se guardó el intento. Mira cómo quedó e inténtalo de nuevo.');
    }
    await recargar();
    setOcupado(null);
  };

  const marcar = async (x: Cobro, cobrada: boolean) => {
    setOcupado(x.id); setAviso('');
    try {
      await marcarCobrada(x.id, cobrada);
      setHecha(cobrada ? x : null); setAnotado(null);
      await recargar();
    } catch (e) {
      logSilentError('admin.tablero.cobro', e);
      setAviso('No se guardó el cambio. Inténtalo de nuevo.');
    }
    setOcupado(null);
  };

  const total = sumar(lista.map((x) => x.monto)).valor;
  return (
    <Franja>
      <Titulo>{total === null ? 'No hay cuotas pendientes anotadas.' : `${usd(total)} por cobrar`}</Titulo>
      {total !== null && (
        <Text style={[s.gris, s.bajoTitulo]}>
          {vencidas.length ? `${usd(sumar(vencidas.map((x) => x.monto)).valor)} ya vencieron. Se llama primero a quien está arriba.`
            : lista.some((x) => x.dias === null) ? 'Hay cobros sin fecha: falta ponerla para saber cuándo llamar.' : 'Nada vencido.'}
        </Text>
      )}
      {!!aviso && !plan && <Nota error>{aviso}</Nota>}
      {hecha && (
        <View style={s.listo} accessibilityLiveRegion="polite">
          <Text style={s.texto}>{usd(hecha.monto)} de {hecha.cliente}: cobrado.</Text>
          <Discreto label="Deshacer" onPress={() => marcar(hecha, false)} disabled={!!ocupado} />
        </View>
      )}
      {anotado && (
        <View style={s.listo} accessibilityLiveRegion="polite">
          <Text style={s.texto}>Intento anotado para {anotado.cliente}.</Text>
          <Discreto label="Deshacer intento" onPress={() => intento(anotado, anotado.intento.intentos + 1, anotado.intento, true)} disabled={!!ocupado} />
        </View>
      )}
      <View style={s.cobros}>
        {lista.map((x) => {
          const vencida = x.dias !== null && x.dias < 0;
          return (
            <View key={x.id} style={s.cobro}>
              <View style={s.cobroFila}>
                <Text style={[s.fuerte, s.crece]}>{x.cliente}</Text>
                <Text style={s.cobroMonto}>{usd(x.monto)}</Text>
              </View>
              <View style={s.cobroFila}>
                <Text style={[s.gris, s.crece]}>{x.nota} · {x.responsable ? `responsable: ${x.responsable}` : 'sin responsable'}</Text>
                <Text style={[s.chico, vencida && s.vencida]}>{cuando(x.dias)}</Text>
              </View>
              {x.intento.intentos > 0 && <Text style={s.chico}>{intentosDe(x.intento)}</Text>}
              <View style={s.acciones}>
                {panel && x.anotada && x.dias !== null && intentando !== x.id && (
                  <Discreto label="Anotar intento" onPress={() => { setIntentando(x.id); setAviso(''); }} disabled={!!ocupado} />
                )}
                {panel && x.anotada && <Discreto label="Marcar cobrada" onPress={() => marcar(x, true)} disabled={!!ocupado} />}
                {panel && x.dias === null && plan?.id !== x.id && (
                  <Discreto label="Poner fechas" onPress={() => { setPlan({ id: x.id, vence: '', cuotas: '1' }); setAviso(''); }} disabled={!!ocupado} />
                )}
              </View>
              {intentando === x.id && (
                <View style={s.form}>
                  <Opciones titulo="¿Qué pasó?" valor={null} opciones={QUE_PASO}
                    elegir={(que_paso) => {
                      if (!ocupado) intento(x, x.intento.intentos, { intentos: x.intento.intentos + 1, ultimo_intento: localDateKey(new Date()), que_paso });
                    }} />
                  <Discreto label="Cancelar" onPress={() => setIntentando(null)} disabled={!!ocupado} />
                </View>
              )}
              {plan?.id === x.id && (
                <View style={s.form}>
                  <Fecha label="Fecha de la próxima cuota" value={plan.vence} onChange={(vence) => setPlan({ ...plan, vence })} />
                  <Campo label="¿En cuántas cuotas paga el resto?" value={plan.cuotas} inputMode="numeric"
                    onChangeText={(cuotas) => setPlan({ ...plan, cuotas })} ayuda="Una por mes, desde esa fecha." />
                  {!!aviso && <Nota error>{aviso}</Nota>}
                  <Boton label="GUARDAR FECHAS" busy={ocupado === x.id} onPress={() => armar(x)} />
                  <Discreto label="Cancelar" onPress={() => { setPlan(null); setAviso(''); }} disabled={!!ocupado} />
                </View>
              )}
            </View>
          );
        })}
      </View>
    </Franja>
  );
}

export const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.black },
  content: { flexGrow: 1, paddingBottom: 64 },
  franja: { paddingHorizontal: 20 },
  franjaDesk: { paddingHorizontal: 72 },
  aire: { paddingVertical: 36 },
  inner: { width: '100%', maxWidth: 1080, alignSelf: 'center' },
  oro: { backgroundColor: palette.gold },
  tinta: { color: palette.ink },

  cabeza: { paddingTop: spacing.lg, borderBottomWidth: 1, borderBottomColor: palette.line },
  volver: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, minHeight: 44 },
  tabs: { flexDirection: 'row', gap: 22 },
  tabsMovil: { gap: 8, justifyContent: 'space-between' },
  tabTextoMovil: { fontSize: 15 },
  tab: { minHeight: 48, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: palette.gold },
  tabTextoOn: { color: palette.ivory, fontFamily: Fonts.sansBold, fontWeight: '700' },

  h1: { fontFamily: Fonts.displayRegular, fontWeight: '400', fontSize: 28, lineHeight: 34, letterSpacing: -0.4, color: palette.ivory, maxWidth: 860 },
  h1Desk: { fontSize: 46, lineHeight: 52 },
  h2: { fontFamily: Fonts.displayRegular, fontWeight: '400', fontSize: 23, lineHeight: 30, color: palette.ivory },
  sub: { marginTop: 12, maxWidth: 620, fontFamily: Fonts.sans, fontSize: 19, lineHeight: 28, color: palette.ink },
  bajoTitulo: { marginTop: 10, maxWidth: 620 },
  texto: { fontFamily: Fonts.sans, fontSize: 17, lineHeight: 24, color: palette.ivory },
  fuerte: { fontFamily: Fonts.sansBold, fontWeight: '700', fontSize: 17, lineHeight: 24, color: palette.ivory },
  gris: { fontFamily: Fonts.sans, fontSize: 17, lineHeight: 25, color: palette.ash },
  chico: { fontFamily: Fonts.sans, fontSize: 15, lineHeight: 21, color: palette.ash },
  apagado: { color: palette.smoke },
  der: { textAlign: 'right' },
  crece: { flex: 1, minWidth: 0 },

  embudo: { marginTop: 28, gap: 8 },
  paso: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pasoTitulo: { width: 112 },
  pasoTituloMovil: { width: 88 },
  pasoTexto: { fontFamily: Fonts.sans, fontSize: 17, lineHeight: 22, color: palette.ink },
  pasoSin: { fontFamily: Fonts.sans, fontSize: 14, lineHeight: 18, color: palette.ink },
  barra: { flex: 1, height: 50, flexDirection: 'row', borderRadius: 8, overflow: 'hidden', backgroundColor: alpha(palette.ink, '1a') },
  barraLlena: { minWidth: 44, justifyContent: 'center', paddingLeft: 12, backgroundColor: palette.ink },
  barraNum: { fontFamily: Fonts.display, fontWeight: '700', fontSize: 21, color: palette.gold },
  barraSin: { flexShrink: 1, borderWidth: 2, borderStyle: 'dashed', borderColor: palette.ink, borderRadius: 8 },

  periodo: { paddingBottom: 28, gap: 12 },
  tasa: { fontFamily: Fonts.displayRegular, fontWeight: '400', fontSize: 24, lineHeight: 34, color: palette.ivory },
  trio: { marginTop: 20, flexDirection: 'row', gap: 16 },
  columna: { flexDirection: 'column' },
  total: { flex: 1, minWidth: 0 },
  grande: { fontFamily: Fonts.displayRegular, fontWeight: '400', fontSize: 26, lineHeight: 34, color: palette.ivory },
  grandeDesk: { fontSize: 34, lineHeight: 44 },
  pago: { marginTop: 18, height: 16, borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: palette.line, backgroundColor: palette.graphiteLight },
  pagoLleno: { height: '100%', backgroundColor: palette.gold },

  dos: { marginTop: 44, paddingTop: 36, gap: 44, borderTopWidth: 1, borderTopColor: palette.line },
  junto: { gap: 0 },
  dosDesk: { flexDirection: 'row', gap: 64 },
  tres5: { flex: 3, minWidth: 0 },
  dos5: { flex: 2, minWidth: 0 },
  tabla: { marginTop: 16 },
  fila: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 10 },
  filaLinea: { borderTopWidth: 1, borderTopColor: palette.line },
  nombre: { flex: 1.5, minWidth: 0 },
  celda: { flex: 1, minWidth: 0 },
  num: { fontFamily: Fonts.sans, fontSize: 16, lineHeight: 24, color: palette.ivory, textAlign: 'right', fontVariant: ['tabular-nums'] },
  pieTabla: { marginTop: 6 },
  motivos: { marginTop: 18, gap: 14 },
  motivo: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  motivoBarra: { marginTop: 4, height: 10, borderRadius: 8, backgroundColor: palette.gold },

  form: { maxWidth: 640 },
  pregunta: { marginTop: 28 },
  preguntaTexto: { marginBottom: 10, fontFamily: Fonts.sansBold, fontWeight: '700', fontSize: 19, lineHeight: 26, color: palette.ivory },
  opciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcion: { minHeight: 48, maxWidth: '100%', justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: palette.smoke },
  opcionOn: { backgroundColor: palette.gold, borderColor: palette.gold },
  opcionTextoOn: { color: palette.ink, fontFamily: Fonts.sansBold, fontWeight: '700' },
  fecha: { marginTop: spacing.xl },
  listo: {
    marginTop: 20, paddingHorizontal: 16, paddingVertical: 6, borderRadius: 8, backgroundColor: palette.graphiteLight,
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16,
  },

  cobros: { marginTop: 26 },
  cobro: { paddingVertical: 16, gap: 4, borderTopWidth: 1, borderTopColor: palette.line },
  cobroFila: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
  cobroMonto: { fontFamily: Fonts.displayRegular, fontWeight: '400', fontSize: 19, lineHeight: 26, color: palette.ivory },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 22 },
  recien: { paddingHorizontal: 16, borderRadius: 8, borderTopWidth: 0, backgroundColor: palette.graphiteLight },
  hoja: { marginTop: 28, padding: 20, borderRadius: 8, borderWidth: 1, borderColor: palette.line },
  vencida: { paddingHorizontal: 9, borderRadius: 8, overflow: 'hidden', backgroundColor: palette.gold, color: palette.ink },
});
