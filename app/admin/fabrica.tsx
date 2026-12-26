/**
 * Contenido y mentorías — la portada y los videos viven en components/admin/contenido.tsx;
 * preparar una mentoría, el lunes o un anuncio, en components/admin/preparar.tsx.
 * Aquí, la ruta y los guiones sueltos. Las hojas se arman en lib/admin/fabricaLogic.ts.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';

import { Camino, ConectarClaude, Portada, TodoLoHablado, VerPieza, VerTema } from '@/components/admin/contenido';
import { Lista, Paso } from '@/components/admin/paso';
import { PrepararAnuncio, PrepararLunes, PrepararMentoria, VerHoja } from '@/components/admin/preparar';
import { SESSION_TOPICS } from '@/data/sessionTopics';
import { useFullPanel } from '@/hooks/use-admin-role';
import { HOJAS, PREGUNTA_LISTA, type Uso } from '@/lib/admin/fabricaLogic';

export default function FabricaScreen() {
  const router = useRouter();
  const { u, i, id, p } = useLocalSearchParams<{ u?: string; i?: string; id?: string; p?: string }>();
  const completo = useFullPanel();
  const ir = (uso: string, n?: number) => router.push(`/admin/fabrica?u=${uso}${n == null ? '' : `&i=${n}`}` as never);

  if (!u) return <Portada />;
  if (u === 'todo') return <TodoLoHablado inicial={p} />;
  if (u === 'camino') return <Camino />;
  if (u === 'claude' && completo) return <ConectarClaude />;
  if (u === 'pieza' && id) return <VerPieza key={id} id={id} />;
  const tema = u === 'tema' ? SESSION_TOPICS[Number(i)] : undefined;
  if (tema) return <VerTema key={tema} tema={tema} />;
  if (u === 'mentoria') return <PrepararMentoria />;
  const indice = i != null && HOJAS[u as Uso]?.[Number(i)] ? Number(i) : undefined;
  if (u === 'lunes') return <PrepararLunes key={`lunes-${i}`} indice={indice} />;
  if (u === 'anuncio') return <PrepararAnuncio key={`anuncio-${i}`} indice={indice} />;
  const hojas = u in HOJAS ? HOJAS[u as Uso] : null;
  if (!hojas) return <Portada />;
  const hoja = i == null ? undefined : hojas[Number(i)];
  if (!hoja) {
    return (
      <Paso key={u} titulo={PREGUNTA_LISTA[u as Uso]}>
        <Lista items={hojas.map((h, n) => ({ titulo: h.nombre, detalle: h.enLista, onPress: () => ir(u, n) }))} />
      </Paso>
    );
  }
  return <VerHoja key={`${u}-${i}`} hoja={hoja} />;
}
