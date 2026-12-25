/** Permisos — quién del equipo puede abrir qué. Tocar a alguien lleva a cambiarlo; ?dar=1 busca a quién darle uno. */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { Boton, Campo, Cargando, Discreto, Lista, Nota, Partes, Paso, Pliegue } from '@/components/admin/paso';
import { norm } from '@/lib/admin/flujoLogic';
import { fetchEquipo } from '@/lib/admin/niveles';
import { CLOSER, comoSeLlama, permisoDe, PERMISOS, type Marcas } from '@/lib/admin/nivelesLogic';
import { fetchUsers } from '@/lib/admin/queries';
import type { AdminUser } from '@/lib/admin/types';

const ORDEN = PERMISOS.map((p) => p.id);

export default function PermisosScreen() {
  const router = useRouter();
  const { dar } = useLocalSearchParams<{ dar?: string }>();
  const [d, setD] = useState<{ gente: AdminUser[]; equipo: (Marcas & { id: string })[] } | null>(null);
  const [falla, setFalla] = useState(false);
  const [q, setQ] = useState('');
  const load = useCallback(async () => {
    setFalla(false);
    try {
      const [gente, equipo] = await Promise.all([fetchUsers(), fetchEquipo()]);
      if (!gente.length) throw new Error('sin lectura');
      setD({ gente, equipo });
    } catch { setFalla(true); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (falla) return <Paso titulo="No pudimos leer los permisos." detalle="Puede ser la conexión."><Boton label="INTENTAR DE NUEVO" onPress={load} /></Paso>;
  if (!d) return <Cargando />;
  const abrir = (id: string) => () => router.push(`/admin/cliente/${id}?v=permiso` as never);

  if (dar) {
    const lista = q.trim() ? d.gente.filter((u) => norm(`${u.name} ${u.email}`).includes(norm(q))) : [];
    return (
      <Paso titulo="¿A quién?" detalle="Tiene que tener cuenta en la app.">
        <Campo label="Su nombre o su correo" value={q} onChangeText={setQ} autoCorrect={false} autoCapitalize="none" />
        {!!q.trim() && !lista.length && <Nota>Nadie con ese nombre. Si es nuevo, primero créale la cuenta.</Nota>}
        <Lista items={lista.slice(0, 12).map((u) => ({ key: u.id, titulo: u.name, detalle: u.email || null, onPress: abrir(u.id) }))} />
      </Paso>
    );
  }
  const equipo = [...d.equipo].sort((a, b) => ORDEN.indexOf(permisoDe(b)) - ORDEN.indexOf(permisoDe(a)));
  return (
    <Paso titulo="Quién puede abrir qué." pie={<Discreto label="Un closer nuevo, sin cuenta todavía" onPress={() => router.push('/admin/closers' as never)} />}>
      <Boton label="DAR UN PERMISO" onPress={() => router.push('/admin/permisos?dar=1' as never)} />
      <Lista items={equipo.map((m) => ({
        key: m.id,
        titulo: d.gente.find((u) => u.id === m.id)?.name ?? 'Cuenta privada',
        detalle: `${comoSeLlama(m)}${m.is_admin && m.full_admin_panel ? ', con ventas y dinero' : ''}`,
        onPress: abrir(m.id),
      }))} />
      <Pliegue titulo="Qué ve cada uno">
        <Partes partes={[...PERMISOS, CLOSER].map((p) => [p.titulo, p.detalle] as const)} />
        <Nota>La cuenta principal solo la cambia su dueño.</Nota>
      </Pliegue>
    </Paso>
  );
}