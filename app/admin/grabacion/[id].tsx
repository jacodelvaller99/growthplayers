/**
 * ¿De quién es esta sesión? — una grabación sin dueño. Al elegir, la IA la
 * convierte en ficha y el mentor la lee antes de aprobarla.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { Cargando, Discreto, Lista, Nota, Partes, Paso, Pliegue } from '@/components/admin/paso';
import { norm } from '@/lib/admin/flujoLogic';
import { fetchUsers } from '@/lib/admin/queries';
import type { AdminUser } from '@/lib/admin/types';
import { showAlert } from '@/lib/confirm';
import { isInternalAccount } from '@/lib/memoryLogic';
import { formatDay } from '@/lib/mentorPrepLogic';
import { assignPlaudImport, fetchPlaudImports, ignorePlaudImport, type PlaudImportRow } from '@/lib/plaud';

export default function GrabacionScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [g, setG] = useState<PlaudImportRow | null | undefined>(undefined);
  const [clientes, setClientes] = useState<AdminUser[]>([]);
  const [ubicando, setUbicando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchPlaudImports(200), fetchUsers()]).then(([gs, us]) => {
      const actual = gs.find((x) => x.id === id) ?? null;
      // El nombre que se oyó en la grabación va primero.
      const pistas = norm(actual?.client_label ?? '').split(/\s+/).filter((p) => p.length > 2);
      const parece = (u: AdminUser) => (pistas.some((p) => norm(u.name).split(/\s+/).includes(p)) ? 0 : 1);
      setClientes(us.filter((u) => !isInternalAccount(u))
        .sort((a, b) => parece(a) - parece(b) || a.name.localeCompare(b.name, 'es')));
      setG(actual);
    });
  }, [id]);

  if (g === undefined) return <Cargando />;
  if (!g) return <Paso titulo="Esta grabación ya no está." detalle="Puede que alguien del equipo ya la haya ubicado." />;
  if (ubicando) return <Cargando texto={`Llenando la ficha de ${ubicando}. Tarda cerca de un minuto.`} />;

  const elegir = async (u: AdminUser) => {
    setUbicando(u.name); setError(null);
    const res = await assignPlaudImport(g.id, u.id);
    // Aunque la respuesta falle (tarda), puede haber quedado: manda lo que diga la base.
    const sesion = (await fetchPlaudImports(200)).find((x) => x.id === g.id);
    if (sesion?.status === 'imported' && sesion.session_id) {
      router.replace(`/admin/cliente/${u.id}?v=ficha&s=${sesion.session_id}&revisar=1` as never);
      return;
    }
    setUbicando(null);
    setError(res.ok ? 'Sigue en proceso. Vuelve en un minuto.' : 'No se pudo llenar la ficha. Inténtalo de nuevo.');
  };
  const descartar = () => showAlert('No es una sesión', 'Sale de los pendientes. La grabación sigue en Plaud.', [
    { text: 'Cancelar', style: 'cancel' },
    {
      text: 'Descartar',
      onPress: async () => {
        const res = await ignorePlaudImport(g.id);
        if (res.ok) router.replace('/admin' as never); else setError('No se pudo descartar. Inténtalo de nuevo.');
      },
    },
  ]);
  const min = g.duration_sec ? Math.round(g.duration_sec / 60) : null;
  return (
    <Paso
      titulo="¿De quién es?"
      detalle={[g.recording_name, g.recorded_at ? formatDay(g.recorded_at) : '', min ? `${min} minutos` : ''].filter(Boolean).join(', ')}
      pie={
        <>
          <Discreto label="No es una sesión de cliente" onPress={descartar} />
          <Discreto label="Ver todas las grabaciones" onPress={() => router.push('/admin/plaud' as never)} />
        </>
      }>
      {error && <Nota error>{error}</Nota>}
      {!!g.plaud_summary && <Pliegue titulo="Ver de qué trata"><Partes partes={[['Resumen', g.plaud_summary]]} /></Pliegue>}
      <Lista items={clientes.map((u) => ({ key: u.id, titulo: u.name, onPress: () => { void elegir(u); } }))} />
    </Paso>
  );
}
