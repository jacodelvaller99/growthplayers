/**
 * Negocio — una frase: cómo vamos. El detalle vive en Uso, Ventas y Dinero.
 */
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { Boton, Cargando, Lista, Paso, Pliegue } from '@/components/admin/paso';
import { accesosPorVencer } from '@/lib/admin/flujoLogic';
import { fetchAllMemberships } from '@/lib/admin/queries';
import { fetchTraction, type Traction } from '@/lib/admin/traction';

/** Las lecturas de fondo que ya existían: siguen enteras, un nivel más adentro. */
const ANALISIS = [
  { titulo: 'Quién podría irse', ruta: '/admin/mission-control' },
  { titulo: 'Tareas de los clientes', ruta: '/admin/mentores/ejecucion' },
  { titulo: 'Riesgo y compromiso', ruta: '/admin/inteligencia' },
  { titulo: 'Cómo duermen', ruta: '/admin/biometria' },
  { titulo: 'Lo que Norman recuerda', ruta: '/admin/memoria' },
  { titulo: 'Ranking', ruta: '/admin/ranking' },
  { titulo: 'Pregúntale a la IA', ruta: '/admin/copilot' },
];

export default function NegocioScreen() {
  const router = useRouter();
  const [t, setT] = useState<Traction | null>(null);
  const [vencen, setVencen] = useState(0);
  const [error, setError] = useState(false);
  const load = useCallback(() => {
    setError(false);
    Promise.all([fetchTraction(), fetchAllMemberships('active')])
      .then(([tr, ms]) => { setVencen(accesosPorVencer(ms).length); setT(tr); })
      .catch(() => setError(true));
  }, []);
  useEffect(load, [load]);

  if (error || t?.totalUsers === 0) {
    return (
      <Paso volver={false} titulo="No pudimos leer los números." detalle="Puede ser la conexión.">
        <Boton label="INTENTAR DE NUEVO" onPress={() => { setT(null); load(); }} />
      </Paso>
    );
  }
  if (!t) return <Cargando texto="Leyendo los números…" />;

  const parte = t.wau / t.totalUsers;
  const animo = parte >= 0.6 ? 'Vamos bien' : parte >= 0.3 ? 'Vamos a medio camino' : 'Falta que entren';
  const ir = (ruta: string) => () => router.push(ruta as never);
  return (
    <Paso
      volver={false}
      titulo={`${animo}: ${t.wau} de ${t.totalUsers} activos.`}
      detalle={vencen === 0 ? 'Esta semana. Ningún acceso vence este mes.' : `Esta semana. ${vencen === 1 ? 'Un acceso vence' : `${vencen} accesos vencen`} este mes.`}>
      {vencen > 0
        ? <Boton label="VER QUIÉNES SON" onPress={ir('/admin/accesos')} />
        : <Boton label="VER QUIÉN ENTRA" onPress={ir('/admin/traccion')} />}
      <Lista items={[
        { titulo: 'Uso', detalle: 'Quién entra y quién no', onPress: ir('/admin/traccion') },
        { titulo: 'Tablero de ventas', detalle: 'Llamadas, dinero, cobros y contratos', onPress: ir('/admin/tablero') },
        { titulo: 'Niveles', detalle: 'Quién tiene cuál y a quién le falta', onPress: ir('/admin/niveles') },
        { titulo: 'Puertas', detalle: 'Quién puede abrir cada espacio', onPress: ir('/admin/puertas') },
        { titulo: 'Closers', detalle: 'Quién vende y quién tiene acceso', onPress: ir('/admin/closers') },
        { titulo: 'Ventas', detalle: 'Qué frena a la gente en las llamadas', onPress: ir('/admin/ventas') },
        { titulo: 'Dinero', detalle: 'Membresías y accesos', onPress: ir('/admin/membresias') },
      ]} />
      <Pliegue titulo="Más análisis">
        <Lista items={ANALISIS.map((a) => ({ titulo: a.titulo, onPress: ir(a.ruta) }))} />
      </Pliegue>
    </Paso>
  );
}
