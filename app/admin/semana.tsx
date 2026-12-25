/**
 * La semana (solo panel completo): de qué se habla y a quién mirar primero.
 * La clase del lunes sale de aquí con SOLO conteos de temas de tres personas o más.
 */
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { Boton, Cargando, Discreto, Lista, Nota, Partes, Paso, Pliegue } from '@/components/admin/paso';
import { fetchUsers, leerResumenes, type PeriodSummary } from '@/lib/admin/queries';
import type { AdminUser } from '@/lib/admin/types';
import {
  BRIEF_MIN_CLIENTS, buildClassBriefPrompt, clientBoard, isInternalAccount, temasDeLaClase, topicTrend, type ClientBoardRow,
} from '@/lib/memoryLogic';
import { makeMinimalContext } from '@/lib/memorySummarizer';
import { streamMentorResponse } from '@/lib/mentor';
import { fetchExecutionDashboard } from '@/lib/mentorExecution';
import { formatDay } from '@/lib/mentorPrepLogic';

const DIA = 86_400_000;
const PERIODOS = [{ dias: 7, titulo: 'Esta semana.', ver: 'Ver la semana' }, { dias: 30, titulo: 'Este mes.', ver: 'Ver el mes' }, { dias: 365, titulo: 'Este año.', ver: 'Ver el año' }];
const DE_SESION = ['plaud', 'mentorship'];
const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

interface Datos { filas: PeriodSummary[]; usuarios: AdminUser[]; vencidas: Record<string, number> }

export default function SemanaScreen() {
  const router = useRouter();
  const [dias, setDias] = useState(7);
  const [d, setD] = useState<Datos | null>(null);
  const [falla, setFalla] = useState(false);
  const [persona, setPersona] = useState<ClientBoardRow | null>(null);
  const [clase, setClase] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setD(null); setFalla(false); setClase(''); setError(false);
    try {
      // Doble ventana: el periodo y el anterior, para ver si un tema sube o baja.
      const [filas, todos, tareas] = await Promise.all([leerResumenes(dias * 2), fetchUsers(), fetchExecutionDashboard()]);
      if (!todos.length) throw new Error('sin usuarios'); // siempre hay al menos uno: el que mira
      const usuarios = todos.filter((u) => !isInternalAccount(u));
      const clientes = new Set(usuarios.map((u) => u.id));
      return {
        filas: filas.filter((r) => r.user_id.startsWith('plaud:') || clientes.has(r.user_id)),
        usuarios,
        vencidas: Object.fromEntries(tareas.filter((t) => clientes.has(t.user_id)).map((t) => [t.user_id, t.overdue])),
      };
    } catch { return null; }
  }, [dias]);
  const abrir = useCallback(() => {
    let vivo = true; // al cambiar de periodo, una lectura vieja no pisa a la nueva
    load().then((x) => { if (vivo) { setD(x); setFalla(!x); } });
    return () => { vivo = false; };
  }, [load]);
  useEffect(() => abrir(), [abrir]);

  if (falla) return <Paso titulo="No pudimos leer la semana." detalle="Puede ser la conexión."><Boton label="INTENTAR DE NUEVO" onPress={abrir} /></Paso>;
  if (!d) return <Cargando />;

  if (persona) {
    const conCuenta = !persona.id.startsWith('plaud:');
    return (
      <Paso
        volver={() => setPersona(null)}
        titulo={`${persona.name}.`}
        detalle={persona.overdue ? cuantos(persona.overdue, 'acuerdo vencido', 'acuerdos vencidos') : null}>
        <Partes partes={[
          ['De qué ha hablado', persona.topics.join('\n') || 'Sin sesión en este tiempo.'],
          ...(persona.snippet ? [['Lo último', persona.snippet.length >= 260 ? `${persona.snippet}…` : persona.snippet] as const] : []),
          ...(persona.lastAt ? [['Cuándo', `${formatDay(persona.lastAt)}. ${cuantos(persona.count, 'resumen', 'resúmenes')} en total.`] as const] : []),
        ]} />
        {conCuenta
          ? <Boton label="ABRIR SU FICHA" onPress={() => router.push(`/admin/cliente/${persona.id}` as never)} />
          : <Nota>No tiene cuenta en la app: solo está lo grabado.</Nota>}
      </Paso>
    );
  }

  const corte = Date.now() - dias * DIA;
  const actuales = d.filas.filter((r) => new Date(r.created_at).getTime() >= corte);
  const temas = topicTrend(actuales, d.filas.filter((r) => new Date(r.created_at).getTime() < corte));
  const conSesion = new Set(actuales.filter((r) => DE_SESION.includes(r.source_type)).map((r) => r.user_id));
  const sinSesion = d.usuarios.filter((u) => !!u.subscription_tier && u.subscription_tier !== 'free' && !conSesion.has(u.id));
  const tablero = clientBoard(actuales, Object.fromEntries(d.usuarios.map((u) => [u.id, u.name])), d.vencidas);
  const personas = new Set(actuales.map((r) => r.user_id)).size;
  const paraClase = temasDeLaClase(actuales.filter((r) => DE_SESION.includes(r.source_type)));
  const periodo = PERIODOS.find((p) => p.dias === dias)!;

  const preparar = async () => {
    setOcupado(true); setClase(''); setError(false);
    let out = '';
    try {
      await streamMentorResponse(makeMinimalContext('Norman'), buildClassBriefPrompt(paraClase), [], (t) => { out += t; setClase(out); }, undefined, false);
    } catch { /* se avisa abajo */ }
    setError(!out.trim());
    setOcupado(false);
  };
  const fila = (c: ClientBoardRow) => ({
    key: c.id, titulo: c.name, onPress: () => setPersona(c),
    detalle: [c.overdue ? cuantos(c.overdue, 'vencido', 'vencidos') : null, c.topics.join(', ') || 'Sin sesión'].filter(Boolean).join('. '),
  });

  return (
    <Paso
      titulo={periodo.titulo}
      detalle={personas ? `Hablamos con ${cuantos(personas, 'persona', 'personas')}.` : 'Todavía no hay sesiones en este tiempo.'}
      pie={PERIODOS.filter((p) => p.dias !== dias).map((p) => <Discreto key={p.dias} label={p.ver} onPress={() => setDias(p.dias)} />)}>
      {temas.length > 0 && (
        <Partes partes={temas.slice(0, 3).map((t) => [t.topic, `${cuantos(t.count, 'vez', 'veces')}. ${
          t.prev === 0 ? 'Es nuevo.' : t.count > t.prev ? `Sube: antes ${t.prev}.` : t.count < t.prev ? `Baja: antes ${t.prev}.` : 'Igual que antes.'}`] as const)} />
      )}
      {paraClase.length > 0
        ? <Boton label={ocupado ? 'PREPARANDO…' : clase ? 'PREPARARLA DE NUEVO' : 'PREPARAR LA CLASE DEL LUNES'} busy={ocupado} onPress={() => { void preparar(); }} />
        : <Nota>{`La clase del lunes necesita un tema que compartan ${BRIEF_MIN_CLIENTS} personas. Con menos, alguien se reconocería.`}</Nota>}
      {error && <Nota error>La IA no respondió. Inténtalo de nuevo.</Nota>}
      {!!clase && <Partes voz partes={[['La clase', clase]]} />}

      {temas.length > 3 && (
        <Pliegue titulo={`Los otros temas (${temas.length - 3})`}>
          <Partes partes={temas.slice(3).map((t) => [t.topic, `${cuantos(t.count, 'vez', 'veces')}, antes ${t.prev}`] as const)} />
        </Pliegue>
      )}
      <Pliegue titulo={`Cómo está cada cliente (${tablero.length})`}>
        {tablero.length ? <Lista items={tablero.map(fila)} /> : <Nota>Nadie tuvo actividad en este tiempo.</Nota>}
      </Pliegue>
      <Pliegue titulo={`Sin sesión en ${dias} días (${sinSesion.length})`}>
        {sinSesion.length
          ? <Lista items={sinSesion.map((u) => ({ key: u.id, titulo: u.name, onPress: () => router.push(`/admin/cliente/${u.id}` as never) }))} />
          : <Nota>Todos tuvieron sesión.</Nota>}
      </Pliegue>
      <Discreto label="Qué frena a la gente en ventas" onPress={() => router.push('/admin/ventas' as never)} />
    </Paso>
  );
}
