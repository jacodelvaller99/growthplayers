/**
 * Preparar una mentoría, el lunes o un anuncio. Cada una abre con una propuesta
 * hecha con lo que ya sabemos; elegir otra cosa queda plegado.
 */
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { cuantos, listo, llevar, RUTA, useCarga } from '@/components/admin/contenido';
import { Boton, Cargando, Discreto, Lista, Nota, Partes, Paso, Pliegue } from '@/components/admin/paso';
import { PERFILES } from '@/data/fabrica';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { crearPieza, escribirLunes, fetchLunes, fetchPiezas } from '@/lib/admin/contenido';
import { DE_MENTORIA, HOJAS, textoDe, type Hoja } from '@/lib/admin/fabricaLogic';
import { ANUNCIO, LUNES, perfilDe, quienSigue, sePauta, temaDelAnuncio, temaDelLunes } from '@/lib/admin/prepararLogic';
import { fetchLoHablado, fetchMentorBoard, fetchSaleCalls } from '@/lib/admin/queries';
import { logSilentError } from '@/lib/observability';

/** Una hoja lista para leer. `arriba` va antes del texto; sin él, el botón es copiar. */
export function VerHoja({ hoja, arriba, extra = '' }: { hoja: Hoja; arriba?: ReactNode; extra?: string }) {
  const [copiado, setCopiado] = useState<'si' | 'no' | null>(null);
  const copiar = async () => setCopiado((await llevar(extra + textoDe(hoja))) ? 'si' : 'no');
  const label = Platform.OS !== 'web' ? 'Compartir todo' : copiado === 'si' ? 'Copiado' : 'Copiar todo';
  return (
    <Paso texto titulo={hoja.titulo} detalle={hoja.detalle} pie={arriba ? <Discreto label={label} onPress={copiar} /> : undefined}>
      {arriba ?? <Boton label={label.toUpperCase()} onPress={copiar} />}
      {copiado === 'no' && <Nota error>No se pudo copiar. Selecciona el texto a mano.</Nota>}
      {hoja.abierto.map(({ parte, nota }, n) => (
        <View key={parte[0]}>
          <Partes voz={hoja.voz || n === 0} partes={[parte]} />
          {!!nota && <Nota>{`Para ti, no se lee: ${nota}`}</Nota>}
        </View>
      ))}
      {hoja.pliegues.map((g) => <Pliegue key={g.titulo} titulo={g.titulo}><Partes partes={g.partes} /></Pliegue>)}
    </Paso>
  );
}

// ─── Una mentoría ────────────────────────────────────────────────────────────
const leerQuienes = async () => {
  const [clientes, hablado] = await Promise.all([fetchMentorBoard(), fetchLoHablado().catch(() => null)]);
  return { clientes: clientes.filter((c) => !hablado?.internas.has(c.user_id)), sesiones: hablado?.sesiones ?? [] };
};

export function PrepararMentoria() {
  const router = useRouter();
  const { userId } = useLifeFlow();
  const [dato, , releer] = useCarga(leerQuienes, 'preparar.mentoria');
  const quienes = listo(dato) ? quienSigue(dato.clientes, dato.sesiones, userId) : [];
  const filas = (xs: typeof quienes) => (
    <Lista items={xs.map((c) => ({ key: c.id, titulo: c.nombre, detalle: c.detalle, onPress: () => router.push(`/admin/cliente/${c.id}?v=prep` as never) }))} />
  );
  return (
    <Paso titulo="¿Con quién es la mentoría?" detalle="Elige a la persona y sale la sesión armada, con lo que quedó pendiente.">
      {dato === 'cargando' && <Nota>Mirando quién sigue…</Nota>}
      {dato !== 'cargando' && quienes.length === 0 && (
        <>
          <Nota error>No vemos clientes. Puede ser la conexión.</Nota>
          <Discreto label="Intentar otra vez" onPress={releer} />
        </>
      )}
      {quienes.length > 0 && filas(quienes.slice(0, 5))}
      {quienes.length > 5 && <Pliegue titulo={`Ver los otros ${quienes.length - 5}`}>{filas(quienes.slice(5))}</Pliegue>}
      <Pliegue titulo="Guiones y momentos difíciles">
        <Lista items={DE_MENTORIA.map((x) => ({
          titulo: x.titulo, detalle: x.detalle,
          onPress: () => router.push(`${RUTA}?u=${x.uso}${HOJAS[x.uso].length === 1 ? '&i=0' : ''}` as never),
        }))} />
      </Pliegue>
    </Paso>
  );
}

// ─── El lunes ────────────────────────────────────────────────────────────────
export function PrepararLunes({ indice }: { indice?: number }) {
  const router = useRouter();
  const [hablado] = useCarga(fetchLoHablado, 'preparar.lunes');
  const [escritos, setEscritos] = useCarga(fetchLunes, 'preparar.lunes.escritos');
  const [estado, setEstado] = useState<'escribiendo' | 'fallo' | null>(null);
  if (indice == null && (hablado === 'cargando' || escritos === 'cargando')) return <Cargando texto="Mirando qué se está repitiendo…" />;

  const lo = listo(hablado) ? hablado : null;
  const propuesto = lo ? temaDelLunes(lo.temas, listo(escritos) ? escritos : []).topic : null;
  const n = indice ?? Math.max(0, HOJAS.lunes.findIndex((h) => h.nombre === propuesto));
  const hoja = HOJAS.lunes[n]!;
  const sesiones = lo?.sesiones.filter((x) => x.key_topics?.includes(hoja.nombre)) ?? [];
  const escrito = listo(escritos) ? escritos.find((p) => p.tema === LUNES + hoja.nombre) : undefined;

  const escribir = async () => {
    if (!lo || !listo(escritos)) return;
    setEstado('escribiendo');
    try {
      const deHoy = escrito && Date.now() - new Date(escrito.created_at).getTime() < 7 * 86_400_000 ? escrito : undefined;
      const nuevo = await escribirLunes(hoja.nombre, lo, deHoy);
      setEscritos([nuevo, ...escritos.filter((x) => x.id !== nuevo.id)]);
      setEstado(null);
    } catch (e) {
      logSilentError('preparar.lunes.escribir', e);
      setEstado('fallo');
    }
  };
  const ocupado = estado === 'escribiendo';
  return (
    <VerHoja
      hoja={hoja}
      extra={escrito ? `${escrito.guion.map((g) => `${g.segundos}\n\n${g.voz}${g.pantalla ? `\n\n[Para ti, no se lee: ${g.pantalla}]` : ''}`).join('\n\n\n')}\n\n\n` : ''}
      arriba={(
        <>
          {lo && <Nota>{cuantos(sesiones)}</Nota>}
          {(hablado === 'error' || escritos === 'error') && <Nota error>No cargó lo que se habló. El guion de abajo sí está completo.</Nota>}
          {escrito ? (
            <>
              <Nota>Hecho con los temas que se cruzan en las mentorías. Ninguna sesión se usó: léelo tranquilo y ajústalo a tu voz.</Nota>
              {escrito.guion.map((g, k) => (
                <View key={k}>
                  <Partes voz partes={[[g.segundos, g.voz]]} />
                  {!!g.pantalla && <Nota>{`Para ti, no se lee: ${g.pantalla}`}</Nota>}
                </View>
              ))}
              <Discreto label={ocupado ? 'Escribiendo…' : 'Escribirlo otra vez'} disabled={ocupado} onPress={escribir} />
            </>
          ) : (
            <>
              <Boton label={ocupado ? 'ESCRIBIENDO…' : 'ADAPTARLO A LO QUE SE HABLÓ'} busy={ocupado} disabled={!lo || !listo(escritos)} onPress={escribir} />
              <Nota>Claude escribe la apertura, dos ejemplos, la pregunta y la tarea. El guion de 45 minutos ya está abajo.</Nota>
            </>
          )}
          {estado === 'fallo' && <Nota error>No se pudo escribir. Inténtalo otra vez.</Nota>}
          <Pliegue titulo="Elegir otro tema">
            <Lista items={HOJAS.lunes.map((h, k) => ({
              titulo: h.nombre, detalle: h.enLista ?? (lo ? cuantos(lo.sesiones.filter((x) => x.key_topics?.includes(h.nombre))) : null),
              onPress: () => router.push(`${RUTA}?u=lunes&i=${k}` as never),
            })).filter((x) => x.titulo !== hoja.nombre)} />
          </Pliegue>
        </>
      )}
    />
  );
}

// ─── Un anuncio ──────────────────────────────────────────────────────────────
const leerLlamadas = () => fetchSaleCalls(365);

export function PrepararAnuncio({ indice }: { indice?: number }) {
  const router = useRouter();
  const [hablado] = useCarga(fetchLoHablado, 'preparar.anuncio');
  const [piezas] = useCarga(fetchPiezas, 'preparar.anuncio.piezas');
  const [llamadas] = useCarga(leerLlamadas, 'preparar.anuncio.llamadas');
  const [estado, setEstado] = useState<'escribiendo' | 'fallo' | null>(null);
  if (indice == null && hablado === 'cargando') return <Cargando texto="Mirando a quién hablarle…" />;

  const lo = listo(hablado) ? hablado : null;
  const n = indice ?? (lo ? perfilDe(temaDelAnuncio(lo.temas).topic) : 0);
  const perfil = PERFILES[n]!;
  const tema = lo ? temaDelAnuncio(lo.temas, n) : null;
  const hechos = listo(piezas) ? piezas.filter((p) => p.tema === ANUNCIO + perfil.nombre) : [];
  const voces = listo(llamadas) ? llamadas.length : 0;

  const escribir = async () => {
    if (!lo || !tema || !listo(piezas)) return;
    setEstado('escribiendo');
    try {
      const p = await crearPieza(tema.topic, lo, piezas, { perfil, llamadas: listo(llamadas) ? llamadas : [] });
      router.push(`${RUTA}?u=pieza&id=${p.id}` as never);
      setEstado(null);
    } catch (e) {
      logSilentError('preparar.anuncio.escribir', e);
      setEstado('fallo');
    }
  };
  const ocupado = estado === 'escribiendo';
  return (
    <VerHoja
      hoja={HOJAS.anuncio[n]!}
      arriba={(
        <>
          {sePauta(perfil) ? (
            <>
              <Boton label={ocupado ? 'ESCRIBIENDO…' : 'ESCRIBIR UNO NUEVO'} busy={ocupado} disabled={!lo || !listo(piezas) || llamadas === 'cargando'} onPress={escribir} />
              {tema && <Nota>{`Sale de «${tema.topic}», que hoy se repite en las mentorías${voces ? `, y de ${voces} ${voces === 1 ? 'llamada' : 'llamadas'} de venta` : ''}. Tú lo apruebas.`}</Nota>}
            </>
          ) : <Nota>A esta persona no le hacemos anuncios. Le sirve el contenido abierto.</Nota>}
          {(hablado === 'error' || piezas === 'error') && <Nota error>No cargó todo. Vuelve a entrar para escribir uno nuevo.</Nota>}
          {estado === 'fallo' && <Nota error>No se pudo escribir. Inténtalo otra vez.</Nota>}
          {hechos.length > 0 && <Pliegue titulo={`Ya escritos (${hechos.length})`}><Lista items={hechos.map((p) => ({ key: p.id, titulo: p.titulo, onPress: () => router.push(`${RUTA}?u=pieza&id=${p.id}` as never) }))} /></Pliegue>}
          <Pliegue titulo="Hablarle a otra persona">
            <Lista items={PERFILES.map((p, k) => ({ titulo: p.nombre, detalle: p.frase, onPress: () => router.push(`${RUTA}?u=anuncio&i=${k}` as never) })).filter((x) => x.titulo !== perfil.nombre)} />
          </Pliegue>
        </>
      )}
    />
  );
}