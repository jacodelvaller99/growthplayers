/** Tablero de ventas — Resumen, Llamadas, Cerrar llamada, Cobros y Contratos. Diseño: docs/tablero-ventas/index.html. */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { Boton, Cargando, Paso } from '@/components/admin/paso';
import { Contratos } from '@/components/admin/contratosVentas';
import { GuiaVentas } from '@/components/admin/guiaVentas';
import { CerrarLlamada, Cobros, Llamadas, Marco, Resumen, type Vista } from '@/components/admin/tableroVentas';
import { useFullPanel } from '@/hooks/use-admin-role';
import { fetchVentas } from '@/lib/admin/ventas';
import type { Ventas } from '@/lib/admin/ventasLogic';
import { logSilentError } from '@/lib/observability';

export default function TableroScreen() {
  const router = useRouter();
  // Sin panel completo aquí solo entra un closer: la base ya le entrega solo lo suyo.
  const panel = useFullPanel();
  const { v } = useLocalSearchParams<{ v?: string }>();
  // No va en la dirección: es el id de la venta de una persona.
  const [contratoDe, setContratoDe] = useState<string | null>(null);
  const [elegida, setElegida] = useState<{ id: string } | null>(null);
  const vista: Vista = v === 'llamadas' || v === 'llamada' || v === 'cobros' || v === 'contratos' || v === 'guia' ? v : 'resumen';
  const [ventas, setVentas] = useState<Ventas | null>(null);
  const [error, setError] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setVentas(await fetchVentas(!panel));
      setError(false);
    } catch (e) {
      logSilentError('admin.tablero', e);
      setError(true);
    }
  }, [panel]);
  useEffect(() => { cargar(); }, [cargar]);

  // También si falla al refrescar: números viejos de dinero no se dejan pasar por actuales.
  if (error) {
    return (
      <Paso titulo="No pudimos leer las ventas." detalle="Puede ser la conexión. Lo que ya guardaste sigue guardado.">
        <Boton label="INTENTAR DE NUEVO" onPress={() => { setError(false); setVentas(null); cargar(); }} />
      </Paso>
    );
  }
  if (!ventas) return <Cargando texto="Leyendo las ventas…" />;
  return (
    <Marco vista={vista} ir={(x) => router.setParams({ v: x })} volver={panel ? () => router.replace('/admin/negocio' as never) : undefined}>
      {vista === 'resumen' && <Resumen ventas={ventas} />}
      {vista === 'llamadas' && <Llamadas ventas={ventas} recargar={cargar} cerrar={(id) => { setElegida({ id }); router.setParams({ v: 'llamada' }); }} />}
      {/* Siempre montada: mirar el resumen no borra lo escrito ni quita «Deshacer». */}
      <View style={vista !== 'llamada' && { display: 'none' }}>
        <CerrarLlamada ventas={ventas} elegida={elegida} recargar={cargar} verContrato={(id) => { setContratoDe(id); router.setParams({ v: 'contratos' }); }} />
      </View>
      {vista === 'guia' && <GuiaVentas />}
      {vista === 'cobros' && <Cobros ventas={ventas} recargar={cargar} />}
      {vista === 'contratos' && <Contratos ventas={ventas} recargar={cargar} abierta={contratoDe} abrir={setContratoDe} />}
    </Marco>
  );
}
