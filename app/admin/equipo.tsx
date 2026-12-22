/**
 * El equipo — ¿quién atiende a quién? Un mentor solo ve a sus propios clientes
 * (lo impone la base con mentor_assignments), así que esta pantalla decide eso.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { Boton, Cargando, Lista, Nota, Partes, Paso, Pliegue } from '@/components/admin/paso';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { assignMentor } from '@/lib/admin/actions';
import {
  fetchMentorAssignments, fetchMentorsList, fetchUsers, type MentorInfo,
} from '@/lib/admin/queries';
import type { AdminUser } from '@/lib/admin/types';
import { isInternalAccount } from '@/lib/memoryLogic';

export default function EquipoScreen() {
  const router = useRouter();
  const { userId: adminId } = useLifeFlow();
  const { c } = useLocalSearchParams<{ c?: string }>();
  const [clientes, setClientes] = useState<AdminUser[] | null>(null);
  const [mentores, setMentores] = useState<MentorInfo[]>([]);
  const [asignado, setAsignado] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [us, ms, as] = await Promise.all([fetchUsers(), fetchMentorsList(), fetchMentorAssignments()]);
    setMentores(ms);
    setAsignado(Object.fromEntries(as.map((a) => [a.user_id, a.mentor_id])));
    setClientes(us.filter((u) => !isInternalAccount(u)).sort((a, b) => a.name.localeCompare(b.name, 'es')));
  }, []);
  useEffect(() => { load(); }, [load]);

  if (!clientes) return <Cargando />;
  const nombreMentor = (id?: string) => (id ? mentores.find((m) => m.id === id)?.name ?? 'Mentor' : 'Sin mentor');

  if (listo && c) {
    return (
      <Paso volver={false} titulo={listo}>
        <Boton label="VER CLIENTE" onPress={() => router.replace(`/admin/cliente/${c}` as never)} />
      </Paso>
    );
  }

  if (c) {
    const nombre = clientes.find((u) => u.id === c)?.name ?? 'este cliente';
    const asignar = async (mentorId: string | null) => {
      if (!adminId || ocupado) return;
      setOcupado(true); setError(null);
      const res = await assignMentor({ adminId, userId: c, mentorId });
      setOcupado(false);
      if (!res.success) { setError('No se guardó. Inténtalo de nuevo.'); return; }
      setListo(mentorId ? `${nombreMentor(mentorId)} atiende a ${nombre}.` : `${nombre} queda sin mentor.`);
    };
    return (
      <Paso key={c} titulo={`¿Quién atiende a ${nombre}?`}>
        {error && <Nota error>{error}</Nota>}
        {ocupado && <Nota>Guardando…</Nota>}
        <Lista items={[
          ...mentores.map((m) => ({
            key: m.id, titulo: m.name, detalle: asignado[c] === m.id ? 'Lo atiende hoy' : null, onPress: () => { void asignar(m.id); },
          })),
          ...(asignado[c] ? [{ key: 'nadie', titulo: 'Nadie por ahora', onPress: () => { void asignar(null); } }] : []),
        ]} />
      </Paso>
    );
  }

  return (
    <Paso titulo="¿Quién atiende a quién?" pie={<Nota>Un mentor solo ve a sus propios clientes.</Nota>}>
      <Lista items={clientes.map((u) => ({
        key: u.id, titulo: u.name, detalle: nombreMentor(asignado[u.id]),
        onPress: () => router.push(`/admin/equipo?c=${u.id}` as never),
      }))} />
      <Pliegue titulo="Cuántos lleva cada mentor">
        <Partes partes={mentores.map((m) => {
          const n = clientes.filter((u) => asignado[u.id] === m.id).length;
          return [m.name, `${n} ${n === 1 ? 'cliente' : 'clientes'}`] as const;
        })} />
      </Pliegue>
    </Paso>
  );
}
