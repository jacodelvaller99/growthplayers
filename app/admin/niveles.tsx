/**
 * Niveles — quién tiene qué, y a quién le falta el que compró.
 *   (sin nada)   los niveles + quién compró y no lo tiene
 *   ?n=<id>      las personas de un nivel (?n=antes: acceso de antes, sin nivel)
 *   ?v=ciclo     de la venta a la renovación, y dónde se queda la gente
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { hastaCuando } from '@/components/admin/niveles';
import { Boton, Cargando, Discreto, Lista, Nota, Paso, Pliegue } from '@/components/admin/paso';
import { accesosPorVencer } from '@/lib/admin/flujoLogic';
import { fetchMembresias } from '@/lib/admin/niveles';
import { cicloDe, cuantoDura, leFalta, nivelesDe, personasDe, type Ciclo, type Nivel, type Persona } from '@/lib/admin/nivelesLogic';
import { fetchMentorAssignments, fetchUsers } from '@/lib/admin/queries';
import { fetchVentas } from '@/lib/admin/ventas';
import { isInternalAccount } from '@/lib/memoryLogic';

const n = (x: number, uno: string, varios: string) => `${x} ${x === 1 ? uno : varios}`;

export default function NivelesScreen() {
  const router = useRouter();
  const { n: cual, v } = useLocalSearchParams<{ n?: string; v?: string }>();
  const [d, setD] = useState<{ niveles: Nivel[]; gente: Persona[]; ciclo: Ciclo; vencen: number } | null>(null);
  const [falla, setFalla] = useState(false);
  const load = useCallback(async () => {
    setFalla(false);
    try {
      const [ventas, ms, us, asignados] = await Promise.all([fetchVentas(), fetchMembresias(), fetchUsers(), fetchMentorAssignments()]);
      // Siempre hay cuentas: una lista vacía es una lectura fallida, no «nadie».
      if (!us.length) throw new Error('sin lectura');
      const niveles = nivelesDe(ventas.programas);
      const clientes = us.filter((u) => !isInternalAccount(u));
      const gente = personasDe(clientes, ms, ventas);
      const suyos = ms.filter((m) => clientes.some((u) => u.id === m.user_id));
      setD({ niveles, gente, ciclo: cicloDe(ventas, gente, new Set(asignados.map((a) => a.user_id)), niveles), vencen: accesosPorVencer(suyos).length });
    } catch { setFalla(true); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (falla) return <Paso titulo="No pudimos leer los niveles." detalle="Puede ser la conexión."><Boton label="INTENTAR DE NUEVO" onPress={load} /></Paso>;
  if (!d) return <Cargando />;
  const { niveles, gente, ciclo } = d;
  const ir = (ruta: string) => () => router.push(ruta as never);
  const abrir = (p: Persona) => ir(`/admin/cliente/${p.id}?v=nivel`);

  if (v === 'ciclo') {
    const pasos = [
      { titulo: '1. Venta', falta: ciclo.sinContrato, detalle: n(ciclo.sinContrato, 'venta sin contrato', 'ventas sin contrato'), ruta: '/admin/tablero?v=contratos' },
      { titulo: '2. Cuenta en la app', falta: ciclo.sinCuenta, detalle: n(ciclo.sinCuenta, 'contrato sin unir a su cuenta', 'contratos sin unir a su cuenta'), ruta: '/admin/tablero?v=contratos' },
      { titulo: '3. Nivel', falta: ciclo.sinNivel, detalle: n(ciclo.sinNivel, 'persona sin el nivel que compró', 'personas sin el nivel que compraron'), ruta: '/admin/niveles' },
      { titulo: '4. Mentor', falta: ciclo.sinMentor, detalle: n(ciclo.sinMentor, 'persona sin mentor', 'personas sin mentor'), ruta: '/admin/equipo' },
      { titulo: '5. Mentorías', falta: 0, detalle: 'Preparar, dar la sesión y aprobar la ficha', ruta: '/admin/clientes' },
      { titulo: '6. Renovar o subir de nivel', falta: d.vencen, detalle: n(d.vencen, 'acceso vence este mes', 'accesos vencen este mes'), ruta: '/admin/accesos' },
    ];
    const primero = pasos.find((p) => p.falta > 0);
    return (
      <Paso titulo="El ciclo de un cliente." detalle={primero ? `Hoy se queda en «${primero.titulo.slice(3)}»: ${primero.detalle}.` : 'Nadie se está quedando a mitad de camino.'}>
        {primero && <Boton label="RESOLVERLO" onPress={ir(primero.ruta)} />}
        <Lista items={pasos.map((p) => ({ titulo: p.titulo, detalle: p.falta === 0 && p.titulo[0] !== '5' ? 'Al día' : p.detalle, onPress: ir(p.ruta) }))} />
      </Paso>
    );
  }

  const antes = gente.filter((p) => p.actual && !p.actual.nivel);
  if (cual) {
    const nivel = niveles.find((x) => x.id === cual);
    const lista = cual === 'antes' ? antes : gente.filter((p) => nivel && p.actual?.nivel === nivel.nombre);
    return (
      <Paso key={cual} titulo={nivel ? `${nivel.nombre}.` : 'Acceso de antes, sin nivel.'}
        detalle={lista.length ? (nivel ? n(lista.length, 'persona lo tiene.', 'personas lo tienen.') : 'Pueden usar la app. Toca a cada persona para darle su nivel.') : 'Nadie por ahora.'}>
        <Lista items={lista.map((p) => ({ key: p.id, titulo: p.nombre, detalle: hastaCuando(p.actual!), onPress: abrir(p) }))} />
        {nivel && <Pliegue titulo="Qué incluye">{nivel.incluye.map((x) => <Nota key={x}>{x}</Nota>)}</Pliegue>}
      </Paso>
    );
  }

  const pendientes = gente.filter((p) => leFalta(p, niveles));
  const sin = gente.filter((p) => !p.actual);
  return (
    <Paso
      titulo={pendientes.length ? `A ${n(pendientes.length, 'persona le falta su nivel', 'personas les falta su nivel')}.` : 'Los niveles.'}
      detalle={pendientes.length ? 'Ya compraron. Toca a cada una y dale el suyo.' : 'Todos los que compraron y tienen cuenta ya tienen su nivel.'}
      pie={
        <>
          <Discreto label="Ver el ciclo completo" onPress={ir('/admin/niveles?v=ciclo')} />
          <Discreto label="Permisos del equipo" onPress={ir('/admin/permisos')} />
        </>
      }>
      {pendientes.length > 0 && <Lista items={pendientes.map((p) => ({ key: p.id, titulo: p.nombre, detalle: `Compró ${p.comprado}`, onPress: abrir(p) }))} />}
      <Pliegue titulo="Quién tiene cada nivel" abierto={!pendientes.length}>
        <Lista items={[
          ...niveles.map((x) => ({
            key: x.id, titulo: x.nombre, detalle: `${n(gente.filter((p) => p.actual?.nivel === x.nombre).length, 'persona', 'personas')}. ${cuantoDura(x.meses)}`, onPress: ir(`/admin/niveles?n=${x.id}`),
          })),
          ...(antes.length ? [{ key: 'antes', titulo: 'Acceso de antes, sin nivel', detalle: n(antes.length, 'persona', 'personas'), onPress: ir('/admin/niveles?n=antes') }] : []),
        ]} />
      </Pliegue>
      <Pliegue titulo={`Darle un nivel a alguien más (${sin.length} sin acceso)`}>
        <Lista items={sin.map((p) => ({ key: p.id, titulo: p.nombre, detalle: 'Sin nivel', onPress: abrir(p) }))} />
      </Pliegue>
    </Paso>
  );
}