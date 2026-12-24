/**
 * Hoy — una decisión a la vez, sobre amarillo. Cuando se acaban, se acabó el día.
 * Qué decisiones hay y en qué orden: `decisionesDeHoy` (lib/admin/flujoLogic).
 */
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { Boton, Cargando, Discreto, Paso } from '@/components/admin/paso';
import { TEMAS_LUNES } from '@/data/fabrica';
import { useAdminRole, useFullPanel } from '@/hooks/use-admin-role';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { buildBoard } from '@/lib/admin/boardLogic';
import { fetchPiezas } from '@/lib/admin/contenido';
import { accesosPorVencer, decisionesDeHoy, type Decision } from '@/lib/admin/flujoLogic';
import {
  countPendingReports, fetchAllMemberships, fetchMentorBoard, fetchLoHablado,
} from '@/lib/admin/queries';
import { fetchVentas } from '@/lib/admin/ventas';
import { cobros, cuandoLlamar, llamadasDe, usd } from '@/lib/admin/ventasLogic';
import { fetchExecutionDashboard } from '@/lib/mentorExecution';
import { fetchPlaudImports, porAprobarFicha, porUbicar } from '@/lib/plaud';
import { localDateKey } from '@/lib/utils';

// Lo que se dejó para después sigue así al volver a Hoy; se olvida al recargar.
// La pantalla lee la copia en estado: el React Compiler memoiza lo que no depende
// de estado o props, y leyendo este Set directo el botón no cambiaba nada.
const recordadas = new Set<string>();

export default function HoyScreen() {
  const router = useRouter();
  const { userId } = useLifeFlow();
  const esAdmin = useAdminRole() === 'admin';
  const completo = useFullPanel();
  const [decisiones, setDecisiones] = useState<Decision[] | null>(null);
  const [sinClientes, setSinClientes] = useState(false);
  const [saltadas, setSaltadas] = useState(() => new Set(recordadas));

  const load = useCallback(async () => {
    const vacio = Promise.resolve([] as never[]);
    const [tablero, ejecucion, membresias, grabaciones, reportes, hablado, piezas, ventas] = await Promise.all([
      fetchMentorBoard(),
      fetchExecutionDashboard().catch(() => []),
      completo ? fetchAllMemberships('active') : vacio,
      fetchPlaudImports(200),
      completo ? countPendingReports() : Promise.resolve(0),
      completo ? fetchLoHablado().catch(() => null) : null,
      completo ? fetchPiezas().catch(() => []) : vacio,
      completo ? fetchVentas().catch(() => null) : null,
    ]);
    setSinClientes(tablero.length === 0);
    // Un admin con clientes propios ve primero a los suyos.
    const mios = tablero.filter((c) => c.mentor_id === userId);
    const { clients } = buildBoard(
      esAdmin && mios.length > 0 ? mios : tablero,
      new Map(ejecucion.map((r) => [r.user_id, { attention: r.attention, overdue: r.overdue, topReason: r.topReason }])),
    );
    const tema = hablado?.temas.semana.find((t) => (t.de === 'semana' || t.de === 'mes') && t.topic !== 'Duelo y pérdidas' /* pide avisar antes y otra persona del equipo */ && TEMAS_LUNES.some((x) => x.nombre === t.topic));
    // Primero las sesiones que dio uno mismo; las demás, solo con el panel completo.
    const mias = grabaciones.filter((g) => g.mentor_id === userId);
    const primera = (f: typeof porUbicar) => f(mias)[0] ?? (completo ? f(grabaciones)[0] : undefined);
    const grabacion = primera(porUbicar);
    const ficha = primera(porAprobarFicha);
    const hoy = localDateKey(new Date());
    const porLlamar = ventas ? llamadasDe(ventas, hoy).volver.filter((l) => !l.seguimiento || l.seguimiento <= hoy) : [];
    const llamar = porLlamar[0];
    const vencidas = ventas ? cobros(ventas, hoy).filter((x) => x.dias !== null && x.dias < 0) : [];
    const debe = vencidas[0];
    setDecisiones(decisionesDeHoy({
      clientes: clients,
      vencen: accesosPorVencer(membresias),
      ficha: ficha && {
        id: ficha.id, nombre: tablero.find((c) => c.user_id === ficha.matched_user_id)?.name ?? ficha.client_label,
      },
      grabacion: grabacion && {
        id: grabacion.id, nombre: grabacion.recording_name, fecha: grabacion.recorded_at, segundos: grabacion.duration_sec,
      },
      reportes,
      cobro: debe && { id: debe.id, cliente: debe.cliente, monto: usd(debe.monto), dias: -debe.dias!, mas: vencidas.length - 1 },
      seguimiento: llamar && { id: llamar.id, cliente: llamar.cliente?.trim() || 'una persona sin nombre', cuando: cuandoLlamar(llamar.seguimiento, hoy), mas: porLlamar.length - 1 },
      piezas,
      temaLunes: tema ? { indice: TEMAS_LUNES.findIndex((x) => x.nombre === tema.topic), nombre: tema.topic } : null,
    }));
  }, [completo, esAdmin, userId]);
  useEffect(() => { load(); }, [load]);

  if (!decisiones) return <Cargando texto="Mirando qué toca hoy…" />;

  if (sinClientes) {
    return (
      <Paso
        volver={false}
        titulo="No vemos clientes todavía."
        detalle={esAdmin ? 'Puede ser la conexión. Inténtalo de nuevo.' : 'Cuando te asignen un cliente, aparece aquí.'}>
        <Boton label="INTENTAR DE NUEVO" onPress={() => { setDecisiones(null); load(); }} />
      </Paso>
    );
  }

  const quedan = decisiones.filter((d) => !saltadas.has(d.id));
  const d = quedan[0];
  if (!d) {
    return (
      <Paso
        volver={false}
        titulo="Eso era todo por hoy."
        pie={
          <>
            {completo && <Discreto label="Ver la semana" onPress={() => router.push('/admin/semana' as never)} />}
            <Discreto label="Ver mis clientes" onPress={() => router.push('/admin/clientes' as never)} />
            {decisiones.length > 0 && (
              <Discreto label="Volver a empezar" onPress={() => { recordadas.clear(); setSaltadas(new Set()); setDecisiones(null); load(); }} />
            )}
          </>
        }
      />
    );
  }

  const saltar = () => { recordadas.add(d.id); setSaltadas(new Set(recordadas)); };
  return (
    <Paso
      oro
      volver={false}
      titulo={d.titulo}
      detalle={d.detalle}
      pie={
        <Discreto
          label={`Dejar para después (${decisiones.length - quedan.length + 1} de ${decisiones.length})`}
          onPress={saltar}
        />
      }>
      <Boton label={d.boton} onPress={() => { if (d.bastaConVer) saltar(); router.push(d.ruta as never); }} />
    </Paso>
  );
}
