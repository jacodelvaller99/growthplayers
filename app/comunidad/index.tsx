/**
 * El Círculo: lo próximo entre miembros, y a un toque todo lo demás.
 * El código de la comunidad se acepta en la plaza; aquí solo se verifica.
 */
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { ENV } from '@/app/config/env';
import { SinDatos, useCarga } from '@/components/circulo-piezas';
import { BotonOro, Fila, Pantalla, TarjetaOro } from '@/components/pantalla';
import { COMMUNITY_EULA_STORAGE_KEY, COMMUNITY_EULA_VERSION } from '@/data/moderation';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { fetchBlockedIds, fetchEvents, fetchMyConnections, fetchMyMemberships, fetchMyRsvps, fetchSpaces } from '@/lib/circle';
import { connectionStateFor, formatEventDate, isUpcoming, sortUpcomingEvents } from '@/lib/circleLogic';
import { readLocal } from '@/storage/local';

const RESPUESTA = { going: 'Vas a ir', maybe: 'Tal vez vayas', declined: 'Dijiste que no' } as const;

export default function CirculoScreen() {
  const router = useRouter();
  const { userId } = useLifeFlow();
  const [aceptado, setAceptado] = useState(true);
  useEffect(() => {
    let vivo = true;
    readLocal<number>(COMMUNITY_EULA_STORAGE_KEY)
      .then((v) => { if (vivo) setAceptado((v ?? 0) >= COMMUNITY_EULA_VERSION); })
      .catch(() => { if (vivo) setAceptado(false); });
    return () => { vivo = false; };
  }, []);

  const { d, falla, cargar } = useCarga(useCallback(async () => {
    const yo = userId ?? null;
    const [eventos, respuestas, espacios, mias, conexiones, bloqueados] = await Promise.all([
      fetchEvents(), fetchMyRsvps(yo), fetchSpaces(), fetchMyMemberships(yo), fetchMyConnections(yo), fetchBlockedIds(yo),
    ]);
    const ahora = new Date();
    const mios = new Set(mias.map((m) => m.space_id));
    const proximos = sortUpcomingEvents(eventos.filter((e) => !bloqueados.has(e.created_by)), ahora).filter((e) => isUpcoming(e, ahora));
    return {
      proximos, respuesta: respuestas.find((r) => r.event_id === proximos[0]?.id)?.status,
      espacios: espacios.filter((x) => mios.has(x.id)),
      red: conexiones.filter((c) => c.status === 'accepted').length,
      solicitudes: conexiones.filter((c) => connectionStateFor(userId ?? '', c) === 'pending_received').length,
    };
  }, [userId]));

  const ir = (r: string) => () => router.push(r as never);
  if (!ENV.socialSpacesEnabled) {
    return <Pantalla meta="EL CÍRCULO" title="Muy pronto." sub="Eventos, espacios y conexiones entre miembros." hero={<BotonOro label="IR A MENSAJES" onPress={ir('/comunidad/mensajes')} />} />;
  }
  if (!d) return <SinDatos meta="EL CÍRCULO" falla={falla} otra={cargar} />;

  const proximo = d.proximos[0];
  const [uno, ...otros] = d.espacios;
  const hero = !aceptado
    ? <TarjetaOro meta="ANTES DE ENTRAR" title={'Lee el código\ny acéptalo.'} detail="Está en la plaza. Toma un minuto." onPress={ir('/bienestar/comunidad')} />
    : proximo
      ? (
        <TarjetaOro
          meta="LO PRÓXIMO" metaRight={d.respuesta ? RESPUESTA[d.respuesta].toUpperCase() : undefined}
          title={proximo.title} detail={formatEventDate(proximo.starts_at, proximo.timezone)}
          onPress={ir(`/comunidad/eventos/${proximo.id}`)}
        />
      )
      : <TarjetaOro meta="EVENTOS" title={'Convoca\nal primero.'} detail="Un café, una caminata o una llamada." onPress={ir('/comunidad/eventos/crear')} />;
  return (
    <Pantalla meta="EL CÍRCULO" title="Tu gente." sub="Nadie crece solo." hero={hero} onRefresh={cargar}>
      <Fila label="EVENTOS" value={d.proximos.length === 1 ? '1 por venir' : d.proximos.length ? `${d.proximos.length} por venir` : 'Ninguno por venir'} onPress={ir('/comunidad/eventos')} />
      <Fila label="ESPACIOS" value={uno ? `${uno.name}${otros.length ? ` y ${otros.length} más` : ''}` : 'Descubre uno'} onPress={ir('/comunidad/espacios')} />
      <Fila
        label="MI RED" tone={d.solicitudes ? 'warn' : undefined}
        value={d.solicitudes ? `${d.solicitudes} ${d.solicitudes === 1 ? 'solicitud' : 'solicitudes'} por responder` : `${d.red} ${d.red === 1 ? 'conexión' : 'conexiones'}`}
        onPress={ir('/comunidad/conexiones')}
      />
      <Fila label="LA PLAZA" value="Lo que comparten todos" onPress={ir('/bienestar/comunidad')} />
      <Fila label="MENSAJES" value="Conversaciones de a dos" onPress={ir('/comunidad/mensajes')} last />
    </Pantalla>
  );
}
