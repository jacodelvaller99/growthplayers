/**
 * Puertas — quién puede abrir cada espacio.
 *   (sin nada)  quién pide entrar + los espacios
 *   ?d=<id>     un espacio: para todos, por nivel, y a quién se le abrió o cerró aparte
 *   ?s=<id>     alguien que pide entrar, con sus respuestas
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { Boton, Cargando, Discreto, Lista, Marcar, Nota, Partes, Paso, Pliegue } from '@/components/admin/paso';
import { cambiarPuerta, decidirEntrada, fetchPuertas, type PuertaAdmin } from '@/lib/admin/puertas';
import { fetchUsers } from '@/lib/admin/queries';
import { showAlert } from '@/lib/confirm';
import { formatDay } from '@/lib/mentorPrepLogic';
import { logSilentError } from '@/lib/observability';

type Datos = Awaited<ReturnType<typeof fetchPuertas>> & { nombres: Record<string, string> };

export default function PuertasScreen() {
  const router = useRouter();
  const { d: cual, s: pedido } = useLocalSearchParams<{ d?: string; s?: string }>();
  const [d, setD] = useState<Datos | null>(null);
  const [falla, setFalla] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState(false);
  const [listo, setListo] = useState<string | null>(null);
  const load = useCallback(async () => {
    setFalla(false);
    try {
      const [p, us] = await Promise.all([fetchPuertas(), fetchUsers()]);
      setD({ ...p, nombres: Object.fromEntries(us.map((u) => [u.id, u.name])) });
    } catch (e) { logSilentError('admin.puertas', e); setFalla(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (falla) return <Paso titulo="No pudimos leer las puertas." detalle="Puede ser la conexión."><Boton label="INTENTAR DE NUEVO" onPress={() => { void load(); }} /></Paso>;
  if (!d) return <Cargando />;
  const nombre = (id: string) => d.nombres[id] ?? 'Cuenta privada';
  const puerta = (id: string) => d.puertas.find((p) => p.id === id)?.nombre ?? id;
  const guardar = async (accion: () => Promise<void>): Promise<boolean> => {
    if (ocupado) return false;
    setOcupado(true); setError(false);
    let ok = true;
    try { await accion(); await load(); } catch (e) { logSilentError('admin.puertas.guardar', e); setError(true); ok = false; }
    setOcupado(false);
    return ok;
  };

  if (listo) return <Paso volver={false} titulo={listo}><Boton label="VOLVER A LAS PUERTAS" onPress={() => { setListo(null); router.replace('/admin/puertas' as never); }} /></Paso>;

  if (pedido) {
    const r = d.pedidos.find((x) => x.id === pedido);
    if (!r) return <Paso titulo="Esa solicitud ya se decidió." />;
    const decidir = (si: boolean) => {
      void guardar(() => decidirEntrada(r.id, si)).then((ok) => { if (ok) setListo(si ? `${nombre(r.user_id)} ya puede entrar a ${puerta(r.door_id)}.` : `${nombre(r.user_id)} no entra por ahora.`); });
    };
    return (
      <Paso titulo={`${nombre(r.user_id)} pide entrar a ${puerta(r.door_id)}.`} detalle={formatDay(r.created_at)}
        pie={<Discreto label="No por ahora" disabled={ocupado} onPress={() => decidir(false)} />}>
        <Partes partes={r.respuestas.map((x) => [x.pregunta, x.respuesta] as const)} />
        {error && <Nota error>No se guardó. Inténtalo de nuevo.</Nota>}
        <Boton label="DEJARLE ENTRAR" busy={ocupado} onPress={() => decidir(true)} />
        <Nota>No le llega ningún correo. Lo verá al abrir la app.</Nota>
      </Paso>
    );
  }

  const p = d.puertas.find((x) => x.id === cual);
  if (p) {
    const suyas = d.personas.filter((x) => x.door_id === p.id);
    const paraTodos = () => {
      if (!p.abierta) { void guardar(() => cambiarPuerta(p.id, { abierta: true })); return; }
      showAlert(`Cerrar ${p.nombre}`, 'Solo podrán entrar el equipo que administra, los niveles que marques y las personas a quienes se la abras.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Cerrar', style: 'destructive', onPress: () => { void guardar(() => cambiarPuerta(p.id, { abierta: false })); } },
      ]);
    };
    const conNivel = (id: string) => () => {
      void guardar(() => cambiarPuerta(p.id, { programas: p.programas.includes(id) ? p.programas.filter((x) => x !== id) : [...p.programas, id] }));
    };
    return (
      <Paso key={p.id} titulo={`${p.nombre}.`} detalle={comoAbre(p, d.programas)}>
        {error && <Nota error>No se guardó. Inténtalo de nuevo.</Nota>}
        <Marcar items={[
          { key: 'todos', titulo: 'Abierta para todos', hecho: p.abierta, busy: ocupado, onPress: paraTodos },
          ...(p.abierta ? [] : d.programas.map((n) => ({ key: n.id, titulo: `Se abre con ${n.nombre}`, hecho: p.programas.includes(n.id), busy: ocupado, onPress: conNivel(n.id) }))),
        ]} />
        <Pliegue titulo={`Abierta o cerrada aparte (${suyas.length})`}>
          {suyas.length === 0 ? <Nota>Nadie. Se hace desde la cuenta de cada cliente, en «Qué puede abrir».</Nota>
            : <Lista items={suyas.map((x) => ({ key: x.user_id, titulo: nombre(x.user_id), detalle: x.abierta ? 'Abierta' : 'Cerrada', onPress: () => router.push(`/admin/cliente/${x.user_id}?v=puertas` as never) }))} />}
        </Pliegue>
      </Paso>
    );
  }

  const n = d.pedidos.length;
  return (
    <Paso titulo={n ? `${n === 1 ? 'Una persona pide' : `${n} personas piden`} entrar.` : 'Las puertas.'} detalle={n ? 'Lee sus respuestas y decide.' : 'Quién puede abrir cada espacio de la app.'}>
      {n > 0 && <Lista items={d.pedidos.map((r) => ({ key: r.id, titulo: nombre(r.user_id), detalle: puerta(r.door_id), onPress: () => router.push(`/admin/puertas?s=${r.id}` as never) }))} />}
      <Pliegue titulo="Los espacios" abierto={!n}>
        <Lista items={d.puertas.map((x) => ({ key: x.id, titulo: x.nombre, detalle: comoAbre(x, d.programas), onPress: () => router.push(`/admin/puertas?d=${x.id}` as never) }))} />
      </Pliegue>
    </Paso>
  );
}

function comoAbre(p: PuertaAdmin, programas: { id: string; nombre: string }[]): string {
  if (p.abierta) return 'Abierta para todos';
  const con = programas.filter((n) => p.programas.includes(n.id)).map((n) => n.nombre);
  return con.length ? `Se abre con ${con.join(', ')}` : 'Cerrada. Entra solo quien tú dejes';
}
