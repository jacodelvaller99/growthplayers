/** Espacios: los tuyos primero, y los que puedes descubrir. */
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

import { Aviso, Discreto, Renglon, SinDatos, Titulo, useCarga } from '@/components/circulo-piezas';
import { BotonOro, Pantalla } from '@/components/pantalla';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { fetchMyMemberships, fetchSpaces, joinSpace } from '@/lib/circle';
import type { Space } from '@/lib/circleLogic';

const detalle = (x: Space) => [`${x.members_count} ${x.members_count === 1 ? 'miembro' : 'miembros'}`, x.description].filter(Boolean).join('. ');
const nombre = (x: Space) => (x.emoji ? `${x.emoji}  ${x.name}` : x.name);

export default function EspaciosScreen() {
  const router = useRouter();
  const { userId } = useLifeFlow();
  const [entrando, setEntrando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { d, setD, falla, cargar } = useCarga(useCallback(async () => {
    const [todos, mias] = await Promise.all([fetchSpaces(), fetchMyMemberships(userId ?? null)]);
    return { todos, mios: new Set(mias.map((m) => m.space_id)) };
  }, [userId]));
  if (!d) return <SinDatos meta="ESPACIOS" falla={falla} otra={cargar} />;

  const unirme = async (x: Space) => {
    if (!userId || entrando) return;
    setEntrando(x.id); setError(null);
    const r = await joinSpace(userId, x.id);
    if (r.success) setD({ ...d, mios: new Set([...d.mios, x.id]) }); else setError(r.error ?? 'No pudimos unirte. Inténtalo de nuevo.');
    setEntrando(null);
  };
  const abrir = (x: Space) => () => router.push(`/comunidad/espacios/${x.id}` as never);
  const mios = d.todos.filter((x) => d.mios.has(x.id));
  const otros = d.todos.filter((x) => !d.mios.has(x.id));
  return (
    <Pantalla
      meta="ESPACIOS" title="Un tema en común." sub={d.todos.length ? 'Entra a uno o crea el tuyo.' : 'Todavía no hay ninguno. Crea el primero.'}
      hero={<BotonOro label="CREAR UN ESPACIO" onPress={() => router.push('/comunidad/espacios/crear' as never)} />} onRefresh={cargar}>
      {error && <Aviso error>{error}</Aviso>}
      {mios.length > 0 && <Titulo>Los tuyos</Titulo>}
      {mios.map((x) => <Renglon key={x.id} titulo={nombre(x)} detalle={detalle(x)} onPress={abrir(x)} />)}
      {otros.length > 0 && <Titulo>Para descubrir</Titulo>}
      {otros.map((x) => (
        <Renglon key={x.id} titulo={nombre(x)} detalle={detalle(x)} onPress={abrir(x)}
          accion={<Discreto label={entrando === x.id ? 'Entrando…' : 'Unirme'} accessibilityLabel={`Unirme a ${x.name}`} disabled={!!entrando} onPress={() => { void unirme(x); }} />} />
      ))}
    </Pantalla>
  );
}
