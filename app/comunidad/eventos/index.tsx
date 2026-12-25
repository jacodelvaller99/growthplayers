/** Eventos: los que vienen a la vista, los pasados plegados. Sin los de personas bloqueadas. */
import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import { Renglon, SinDatos, useCarga } from '@/components/circulo-piezas';
import { BotonOro, Pantalla, Pliegue } from '@/components/pantalla';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { fetchBlockedIds, fetchEvents, fetchMyRsvps } from '@/lib/circle';
import { eventCapacityState, formatEventDate, isUpcoming, sortUpcomingEvents, type CircleEvent, type RsvpStatus } from '@/lib/circleLogic';

const RESPUESTA: Record<RsvpStatus, string> = { going: 'Vas a ir', maybe: 'Tal vez vayas', declined: 'No vas' };

export default function EventosScreen() {
  const router = useRouter();
  const { userId } = useLifeFlow();
  const { d, falla, cargar } = useCarga(useCallback(async () => {
    const [eventos, respuestas, bloqueados] = await Promise.all([fetchEvents(), fetchMyRsvps(userId ?? null), fetchBlockedIds(userId ?? null)]);
    return {
      eventos: sortUpcomingEvents(eventos.filter((e) => !bloqueados.has(e.created_by)), new Date()),
      mias: Object.fromEntries(respuestas.map((r) => [r.event_id, r.status])) as Record<string, RsvpStatus>,
    };
  }, [userId]));
  if (!d) return <SinDatos meta="EVENTOS" falla={falla} otra={cargar} />;

  const ahora = new Date();
  const vienen = d.eventos.filter((e) => isUpcoming(e, ahora));
  const pasados = d.eventos.filter((e) => !isUpcoming(e, ahora));
  const fila = (e: CircleEvent) => {
    const mia = d.mias[e.id];
    const estado = e.status === 'cancelled' ? 'Cancelado' : mia ? RESPUESTA[mia] : eventCapacityState(e) === 'full' ? 'Cupo lleno' : `${e.going_count} ${e.going_count === 1 ? 'va' : 'van'}`;
    return <Renglon key={e.id} titulo={e.title} detalle={`${formatEventDate(e.starts_at, e.timezone).replace(/\.$/, '')}. ${estado}`} onPress={() => router.push(`/comunidad/eventos/${e.id}` as never)} />;
  };
  return (
    <Pantalla
      meta="EVENTOS" title={vienen.length ? 'Lo que viene.' : 'Convoca tú.'}
      sub={vienen.length ? undefined : 'No hay nada por venir. Un café, una caminata o una llamada bastan.'}
      hero={<BotonOro label="CONVOCAR UN EVENTO" onPress={() => router.push('/comunidad/eventos/crear' as never)} />} onRefresh={cargar}>
      {vienen.map(fila)}
      {pasados.length > 0 && <Pliegue label="YA PASARON" value={String(pasados.length)} last>{pasados.map(fila)}</Pliegue>}
    </Pantalla>
  );
}
