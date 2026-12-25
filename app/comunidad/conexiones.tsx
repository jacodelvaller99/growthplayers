/** Mi red: primero quien espera respuesta. Son privadas (RLS: solo quienes participan); rechazar borra la solicitud. */
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Aviso, Discreto, Renglon, SinDatos, Titulo, useCarga } from '@/components/circulo-piezas';
import { Pantalla } from '@/components/pantalla';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { acceptConnection, fetchBlockedIds, fetchMyConnections, fetchNamesFor, removeConnection } from '@/lib/circle';
import { connectionPeerId, connectionStateFor } from '@/lib/circleLogic';

export default function ConexionesScreen() {
  const router = useRouter();
  const { userId } = useLifeFlow();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { d, falla, cargar } = useCarga(useCallback(async () => {
    if (!userId) return { piden: [], red: [] };
    const [todas, bloqueados] = await Promise.all([fetchMyConnections(userId), fetchBlockedIds(userId)]);
    const visibles = todas.filter((c) => !bloqueados.has(connectionPeerId(userId, c)));
    const nombres = await fetchNamesFor(visibles.map((c) => connectionPeerId(userId, c)));
    const filas = visibles.map((c) => {
      const persona = connectionPeerId(userId, c);
      return { id: c.id, persona, nombre: nombres[persona]?.name ?? 'Miembro', avatar: nombres[persona]?.avatar ?? null, estado: connectionStateFor(userId, c) };
    });
    return { piden: filas.filter((x) => x.estado === 'pending_received'), red: filas.filter((x) => x.estado === 'accepted') };
  }, [userId]));
  if (!d) return <SinDatos meta="MI RED" falla={falla} otra={cargar} />;

  const responder = async (id: string, aceptar: boolean) => {
    if (ocupado) return;
    setOcupado(true); setError(null);
    const r = aceptar ? await acceptConnection(id) : await removeConnection(id);
    if (r.success) await cargar(); else setError(r.error ?? 'No se guardó. Inténtalo de nuevo.');
    setOcupado(false);
  };
  const perfil = (id: string) => () => router.push(`/comunidad/perfil/${id}` as never);
  const n = d.piden.length;
  return (
    <Pantalla
      meta="MI RED" title={n ? (n === 1 ? 'Alguien quiere conectar.' : `${n} quieren conectar.`) : 'Tu red.'}
      sub={!n && !d.red.length ? 'Todavía no tienes conexiones. Nacen en el perfil de otros miembros: en eventos, espacios o la plaza.' : undefined} onRefresh={cargar}>
      {error && <Aviso error>{error}</Aviso>}
      {d.piden.map((x) => (
        <Renglon key={x.id} titulo={x.nombre} persona={{ id: x.persona, avatar: x.avatar }} onPress={perfil(x.persona)}
          accion={(
            <View style={s.dos}>
              <Discreto label="Aceptar" accessibilityLabel={`Aceptar a ${x.nombre}`} disabled={ocupado} onPress={() => { void responder(x.id, true); }} />
              <Discreto label="Ahora no" accessibilityLabel={`Rechazar a ${x.nombre}`} disabled={ocupado} onPress={() => { void responder(x.id, false); }} />
            </View>
          )} />
      ))}
      {n > 0 && d.red.length > 0 && <Titulo>Ya conectados</Titulo>}
      {d.red.map((x) => (
        <Renglon key={x.id} titulo={x.nombre} persona={{ id: x.persona, avatar: x.avatar }} onPress={perfil(x.persona)}
          accion={<Discreto label="Escribirle" accessibilityLabel={`Escribirle a ${x.nombre}`} onPress={() => router.push({ pathname: '/comunidad/chat/[id]', params: { id: x.persona, name: x.nombre } } as never)} />} />
      ))}
    </Pantalla>
  );
}
const s = StyleSheet.create({ dos: { flexDirection: 'row', gap: 16 } });
