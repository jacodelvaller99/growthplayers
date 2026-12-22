/** Accesos por vencer — quién y cuándo. Tocar lleva a su cuenta, donde se renueva. */
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { Cargando, Discreto, Lista, Paso } from '@/components/admin/paso';
import { accesosPorVencer } from '@/lib/admin/flujoLogic';
import { fetchAllMemberships } from '@/lib/admin/queries';
import { formatDay } from '@/lib/mentorPrepLogic';

export default function AccesosScreen() {
  const router = useRouter();
  const [vencen, setVencen] = useState<ReturnType<typeof accesosPorVencer> | null>(null);
  useEffect(() => { fetchAllMemberships('active').then((ms) => setVencen(accesosPorVencer(ms))); }, []);
  if (!vencen) return <Cargando />;
  const n = vencen.length;
  return (
    <Paso
      titulo={n === 0 ? 'Ningún acceso vence este mes.' : n === 1 ? 'Un acceso por vencer.' : `${n} accesos por vencer.`}
      pie={<Discreto label="Ver todas las membresías" onPress={() => router.push('/admin/membresias' as never)} />}>
      <Lista items={vencen.map((v) => ({
        key: v.userId,
        titulo: v.nombre,
        detalle: `${new Date(v.expira).getTime() < Date.now() ? 'Venció' : 'Vence'} el ${formatDay(v.expira, false)}`,
        onPress: () => router.push(`/admin/cliente/${v.userId}?v=cuenta` as never),
      }))} />
    </Paso>
  );
}
