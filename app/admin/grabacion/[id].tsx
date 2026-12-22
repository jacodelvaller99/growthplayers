/**
 * Una grabación, dos preguntas en orden: ¿de quién es? y ¿esto fue lo que viste?
 * La IA compara lo que el cliente dijo con lo que marcó en la app; el mentor
 * pone el tercer lado. Hasta que aprueba, nada llega al cliente ni a Norman.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { Boton, Campo, Cargando, Discreto, Lista, Marcar, Nota, Partes, Paso, Pliegue } from '@/components/admin/paso';
import { lineas, norm } from '@/lib/admin/flujoLogic';
import { fetchUsers } from '@/lib/admin/queries';
import type { AdminUser } from '@/lib/admin/types';
import { showAlert } from '@/lib/confirm';
import { isInternalAccount } from '@/lib/memoryLogic';
import { formatDay } from '@/lib/mentorPrepLogic';
import { approvePlaudImport, assignPlaudImport, fetchPlaudImports, ignorePlaudImport, type PlaudImportRow } from '@/lib/plaud';
import { cruzar } from '@/lib/plaudLogic';

const buscar = async (id: string) => (await fetchPlaudImports(200)).find((x) => x.id === id) ?? null;

export default function GrabacionScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [g, setG] = useState<PlaudImportRow | null | undefined>(undefined);
  const [clientes, setClientes] = useState<AdminUser[]>([]);
  const [ubicando, setUbicando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([buscar(id), fetchUsers()]).then(([actual, us]) => {
      // El nombre que se oyó en la grabación va primero.
      const pistas = norm(actual?.client_label ?? '').split(/\s+/).filter((p) => p.length > 2);
      const parece = (u: AdminUser) => (pistas.some((p) => norm(u.name).split(/\s+/).includes(p)) ? 0 : 1);
      setClientes(us.filter((u) => !isInternalAccount(u))
        .sort((a, b) => parece(a) - parece(b) || a.name.localeCompare(b.name, 'es')));
      setG(actual);
    });
  }, [id]);

  if (g === undefined) return <Cargando />;
  if (ubicando) return <Cargando texto={`Leyendo la sesión de ${ubicando}. Tarda cerca de un minuto.`} />;
  if (!g || g.status === 'imported' || g.status === 'ignored') {
    return <Paso titulo="Esta grabación ya no está." detalle="Puede que alguien del equipo ya la haya revisado." />;
  }

  const descartar = () => showAlert('No es una sesión', 'Sale de los pendientes. La grabación original no se borra.', [
    { text: 'Cancelar', style: 'cancel' },
    {
      text: 'Descartar',
      onPress: async () => {
        const res = await ignorePlaudImport(g.id);
        if (res.ok) router.replace('/admin' as never); else setError('No se pudo descartar. Inténtalo de nuevo.');
      },
    },
  ]);

  if (g.status === 'ready' && g.draft) {
    const nombre = clientes.find((u) => u.id === g.matched_user_id)?.name ?? g.client_label ?? 'tu cliente';
    return <Aprobar g={g} nombre={nombre} descartar={descartar} errorPrevio={error} otro={() => setG({ ...g, status: 'pending_review' })} />;
  }

  const elegir = async (u: AdminUser) => {
    setUbicando(u.name); setError(null);
    const res = await assignPlaudImport(g.id, u.id);
    // Aunque la respuesta falle (tarda), puede haber quedado: manda lo que diga la base.
    const ahora = await buscar(g.id);
    setUbicando(null);
    if (ahora?.status === 'ready' && ahora.matched_user_id === u.id) { setG(ahora); return; }
    setError(res.ok ? 'Sigue en proceso. Vuelve en un minuto.' : 'No se pudo leer la sesión. Inténtalo de nuevo.');
  };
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

function Aprobar({ g, nombre, descartar, errorPrevio, otro }: {
  g: PlaudImportRow; nombre: string; descartar: () => void; errorPrevio: string | null; otro: () => void;
}) {
  const router = useRouter();
  const d = g.draft!;
  const [resumen, setResumen] = useState(d.summary);
  const [acuerdos, setAcuerdos] = useState(d.commitments.join('\n'));
  const [vistos, setVistos] = useState<number[]>(() => d.anteriores.flatMap((a, i) => (cruzar(a)?.visto ? [i] : [])));
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const aprobar = async () => {
    setOcupado(true); setError(null);
    const res = await approvePlaudImport(g.id, { summary: resumen, commitments: lineas(acuerdos), cumplidos: vistos });
    // Si la respuesta se perdió, manda lo que diga la base.
    const sesion = res.session_id ?? (await buscar(g.id))?.session_id;
    if (sesion) { router.replace(`/admin/cliente/${g.matched_user_id}?v=ficha&s=${sesion}` as never); return; }
    setOcupado(false);
    setError('No se guardó. Inténtalo de nuevo.');
  };
  const cruces = d.anteriores.flatMap((a, i) => {
    const c = cruzar(a);
    return c ? [{
      key: String(i), titulo: a.texto, detalle: c.detalle, hecho: vistos.includes(i),
      onPress: () => setVistos((v) => (v.includes(i) ? v.filter((x) => x !== i) : [...v, i])),
    }] : [];
  });
  return (
    <Paso
      titulo={`La sesión de ${nombre}.`}
      detalle={cruces.length > 0 ? 'Marca lo que tú también viste.' : 'Léela antes de aprobarla.'}
      pie={
        <>
          <Discreto label="Es de otra persona" onPress={otro} />
          <Discreto label="No es una sesión de cliente" onPress={descartar} />
        </>
      }>
      {cruces.length > 0 && <Marcar items={cruces} />}
      <Partes partes={[['Qué pasó', resumen], ['A qué se comprometió', acuerdos]]} />
      {(error ?? errorPrevio) && <Nota error>{error ?? errorPrevio}</Nota>}
      <Boton label="APROBAR LA FICHA" busy={ocupado} onPress={() => { void aprobar(); }} />
      <Pliegue titulo="Corregir algo">
        <Campo label="Qué pasó" value={resumen} onChangeText={setResumen} multiline />
        <Campo label="A qué se comprometió" ayuda="Un acuerdo por renglón." value={acuerdos} onChangeText={setAcuerdos} multiline />
      </Pliegue>
      {d.delicado.length > 0 && (
        <Pliegue titulo="Lo que dejamos fuera">
          <Nota>{`No llega a la ficha ni a Norman: ${d.delicado.join(', ').toLowerCase()}.`}</Nota>
        </Pliegue>
      )}
    </Paso>
  );
}
