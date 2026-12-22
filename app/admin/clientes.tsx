/**
 * Clientes — ¿a quién vas a ver? Nombre y por qué, quien más lo necesita primero.
 * Un admin ve a todos; un mentor, solo a los suyos (lo decide la base, no esta pantalla).
 */
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { Boton, Campo, Cargando, Discreto, Lista, Nota, Paso } from '@/components/admin/paso';
import { useAdminRole, useFullPanel } from '@/hooks/use-admin-role';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { buildBoard, type BoardClient } from '@/lib/admin/boardLogic';
import { norm } from '@/lib/admin/flujoLogic';
import { fetchMentorBoard } from '@/lib/admin/queries';
import { fetchExecutionDashboard } from '@/lib/mentorExecution';

export default function ClientesScreen() {
  const router = useRouter();
  const { userId } = useLifeFlow();
  const esAdmin = useAdminRole() === 'admin';
  const completo = useFullPanel();
  const [clientes, setClientes] = useState<BoardClient[] | null>(null);
  const [soloMios, setSoloMios] = useState(false);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    const [tablero, ejecucion] = await Promise.all([fetchMentorBoard(), fetchExecutionDashboard().catch(() => [])]);
    setClientes(buildBoard(
      tablero,
      new Map(ejecucion.map((r) => [r.user_id, { attention: r.attention, overdue: r.overdue, topReason: r.topReason }])),
    ).clients);
  }, []);
  useEffect(() => { load(); }, [load]);

  if (!clientes) return <Cargando texto="Cargando tus clientes…" />;

  const mios = clientes.filter((c) => c.mentor_id === userId);
  const lista = (soloMios ? mios : clientes).filter((c) => norm(c.name).includes(norm(q)));
  return (
    <Paso
      volver={false}
      titulo="¿A quién vas a ver?"
      pie={
        <>
          {esAdmin && mios.length > 0 && mios.length < clientes.length && (
            <Discreto label={soloMios ? 'Ver a todos' : 'Ver solo a los míos'} onPress={() => setSoloMios((v) => !v)} />
          )}
          {completo && <Discreto label="Agregar un cliente" onPress={() => router.push('/admin/agregar' as never)} />}
        </>
      }>
      {clientes.length > 8 && (
        <Campo label="Escribe su nombre" value={q} onChangeText={setQ} autoCorrect={false} autoCapitalize="none" />
      )}
      {clientes.length === 0 ? (
        <>
          <Nota>{esAdmin ? 'No pudimos cargar la lista. Puede ser la conexión.' : 'Cuando te asignen un cliente, aparece aquí.'}</Nota>
          <Boton label="INTENTAR DE NUEVO" onPress={() => { setClientes(null); load(); }} />
        </>
      ) : lista.length === 0 ? (
        <Nota>Nadie con ese nombre.</Nota>
      ) : (
        <Lista items={lista.map((c) => ({
          key: c.user_id,
          titulo: c.name,
          detalle: c.reason,
          onPress: () => router.push(`/admin/cliente/${c.user_id}` as never),
        }))} />
      )}
    </Paso>
  );
}
