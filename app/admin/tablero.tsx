/** Tablero de ventas — Resumen, Llamadas, Cerrar llamada, Cobros y Contratos. Diseño: docs/tablero-ventas/index.html. */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { Boton, Cargando, Paso } from '@/components/admin/paso';
import { Contratos } from '@/components/admin/contratosVentas';
import { CerrarLlamada, Cobros, Llamadas, Marco, Resumen, type Vista } from '@/components/admin/tableroVentas';
import { fetchVentas } from '@/lib/admin/ventas';
import type { Ventas } from '@/lib/admin/ventasLogic';
import { logSilentError } from '@/lib/observability';

export default function TableroScreen() {
  const router = useRouter();
  const { v } = useLocalSearchParams<{ v?: string }>();
  // No va en la dirección: es el id de la venta de una persona.
  const [contratoDe, setContratoDe] = useState<string | null>(null);
  const [elegida, setElegida] = useState<{ id: string } | null>(null);
  const vista: Vista = v === 'llamadas' || v === 'llamada' || v === 'cobros' || v === 'contratos' ? v : 'resumen';
  const [ventas, setVentas] = useState<Ventas | null>(null);
  const [error, setError] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setVentas(await fetchVentas());
      setError(false);
    } catch (e) {
      logSilentError('admin.tablero', e);
      setError(true);
    }
  }, []);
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
    <Marco vista={vista} ir={(x) => router.setParams({ v: x })} volver={() => router.replace('/admin/negocio' as never)}>
      {vista === 'resumen' && <Resumen ventas={ventas} />}
      {vista === 'llamadas' && <Llamadas ventas={ventas} cerrar={(id) => { setElegida({ id }); router.setParams({ v: 'llamada' }); }} />}
      {/* Siempre montada: mirar el resumen no borra lo escrito ni quita «Deshacer». */}
      <View style={vista !== 'llamada' && { display: 'none' }}>
        <CerrarLlamada ventas={ventas} elegida={elegida} recargar={cargar} verContrato={(id) => { setContratoDe(id); router.setParams({ v: 'contratos' }); }} />
      </View>
      {vista === 'cobros' && <Cobros ventas={ventas} recargar={cargar} />}
      {vista === 'contratos' && <Contratos ventas={ventas} recargar={cargar} abierta={contratoDe} abrir={setContratoDe} />}
    </Marco>
  );
}
