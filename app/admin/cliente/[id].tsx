/**
 * Un cliente — su portada y lo que cuelga de ella, una cosa por pantalla:
 *   (sin v)          cómo hablarle + PREPARAR LA MENTORÍA
 *   ?v=prep          antes de entrar
 *   ?v=mentorias     una ficha por semana
 *   ?v=ficha&s=id    la ficha fija de ocho partes (&revisar=1 → se aprueba)
 *   ?v=acuerdos · como · quien · cuenta
 *   ?v=nivel         lo que compró · ?v=permiso  lo que abre del panel · ?v=puertas  lo que abre de la app
 * Escribir la sesión vive en /admin/mentor/[id]; todo el detalle de siempre
 * sigue en /admin/usuarios/[id].
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { ENV } from '@/app/config/env';
import { Boton, Campo, Cargando, Discreto, Lista, Marcar, Nota, Partes, Paso, Pliegue } from '@/components/admin/paso';
import { hastaCuando, nombreDelNivel, SuNivel, SuPermiso } from '@/components/admin/niveles';
import { SusPuertas } from '@/components/admin/puertas';
import { TrackingCalendar } from '@/components/admin/TrackingCalendar';
import { AdminNotesCard, ConversationTimeline } from '@/components/memory';
import { useAdminRole, useFullPanel } from '@/hooks/use-admin-role';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import {
  adminToggleMentorshipTask, adminUpdateActionPlan, deleteUserProfile, extendMembership,
  getTeamPassword, sendPasswordRecovery, setUserPassword,
} from '@/lib/admin/actions';
import {
  aprobarPlan, armarFicha, comoEsta, fichasDe, itemsDelPlan, juntarAcuerdos, lineas, nuevaFechaDeAcceso,
  planCorregido, porAprobar, resumenDeSesion, tituloDeSesion, type Acuerdo, type CheckInCorto, type Ficha,
} from '@/lib/admin/flujoLogic';
import {
  fetchMentorAssignments, fetchMentorsList, fetchUserCheckIns, fetchUserDetail, fetchUserMentorship,
  type AdminMentorshipSession, type AdminMentorshipTask,
} from '@/lib/admin/queries';
import { actualDe } from '@/lib/admin/nivelesLogic';
import { fetchVentas } from '@/lib/admin/ventas';
import { ventaDelCliente } from '@/lib/admin/ventasLogic';
import { armarSesion, soloPreguntas, temasDe } from '@/lib/admin/prepararLogic';
import type { AdminUserDetail } from '@/lib/admin/types';
import { showAlert } from '@/lib/confirm';
import {
  addAdminNote, fetchAdminBriefing, fetchAdminNotes, fetchLatestSummaries, fetchMemoryProfile, fetchSessionDigests,
  insertSummary, upsertSessionDigest, type AdminBriefing, type AdminNote, type SessionDigestRow,
} from '@/lib/memory';
import type { MemoryProfile, MemorySummaryRow } from '@/lib/memoryLogic';
import { SEMANAS } from '@/data/fabricaMentorias';
import { deskWeek, mergeAutoPlan } from '@/lib/mentorDeskLogic';
import { fetchUserExecution, updateTask, type ExecutionBundle } from '@/lib/mentorExecution';
import { firstSessionBriefing, formatDay } from '@/lib/mentorPrepLogic';
import { fetchTranscriptOfSession } from '@/lib/plaud';
import { localDateKey } from '@/lib/utils';

interface Datos {
  detalle: AdminUserDetail;
  sesiones: AdminMentorshipSession[];
  semanales: AdminMentorshipTask[];
  digests: SessionDigestRow[];
  resumenes: MemorySummaryRow[];
  perfil: MemoryProfile | null;
  briefing: AdminBriefing | null;
  notas: AdminNote[];
  checkIns: CheckInCorto[];
  ejecucion: ExecutionBundle;
  mentor: string | null;
}

// Cada paso es una ruta (el «atrás» del navegador funciona) y monta de nuevo:
// sin esto, abrir «Sus acuerdos» volvería a leer todo el expediente.
const VIGENCIA_MS = 60_000;
const guardados = new Map<string, { t: number; d: Datos }>();

async function cargar(id: string, miNombre: string | undefined, esAdmin: boolean): Promise<Datos | null> {
  const [detalle, mentoria, digests, resumenes, perfil, briefing, notas, checkIns, ejecucion, asignaciones, mentores] = await Promise.all([
    fetchUserDetail(id), fetchUserMentorship(id), fetchSessionDigests(id), fetchLatestSummaries(id, 60),
    fetchMemoryProfile(id), fetchAdminBriefing(id), esAdmin ? fetchAdminNotes(id) : [], fetchUserCheckIns(id), fetchUserExecution(id),
    esAdmin ? fetchMentorAssignments() : [], esAdmin ? fetchMentorsList() : [],
  ]);
  if (!detalle) return null;
  const mentorId = asignaciones.find((a) => a.user_id === id)?.mentor_id;
  return {
    detalle, sesiones: mentoria.sessions, semanales: mentoria.tasks, digests, resumenes, perfil, briefing, notas,
    checkIns: checkIns as CheckInCorto[], ejecucion,
    mentor: esAdmin ? mentores.find((m) => m.id === mentorId)?.name ?? null : miNombre ?? null,
  };
}

export default function ClienteScreen() {
  const router = useRouter();
  const { id, v, s, revisar } = useLocalSearchParams<{ id: string; v?: string; s?: string; revisar?: string }>();
  const { userId: yo, state } = useLifeFlow();
  const esAdmin = useAdminRole() === 'admin';
  const [d, setD] = useState<Datos | null>(guardados.get(id)?.d ?? null);
  const [falta, setFalta] = useState(false);
  // Recién llenada, la copia guardada todavía no tiene la ficha: se espera la lectura.
  const [leyendo, setLeyendo] = useState(revisar === '1');
  const miNombre = state.profile?.name;

  const load = useCallback(async () => {
    setFalta(false);
    const nuevo = await cargar(id, miNombre, esAdmin).catch(() => null);
    if (nuevo) { guardados.set(id, { t: Date.now(), d: nuevo }); setD(nuevo); } else { setD(null); setFalta(true); }
    setLeyendo(false);
  }, [id, miNombre, esAdmin]);
  useEffect(() => {
    const g = guardados.get(id);
    if (g && revisar !== '1' && Date.now() - g.t < VIGENCIA_MS) { setD(g.d); return; }
    load();
  }, [id, revisar, load]);

  const cambiar = (parte: Partial<Datos>) => setD((prev) => {
    if (!prev) return prev;
    const nuevo = { ...prev, ...parte };
    guardados.set(id, { t: guardados.get(id)?.t ?? Date.now(), d: nuevo });
    return nuevo;
  });

  if (falta) {
    return (
      <Paso titulo="No pudimos abrir este cliente." detalle="Puede ser la conexión, o que ya no lo atiendas.">
        <Boton label="INTENTAR DE NUEVO" onPress={load} />
      </Paso>
    );
  }
  const sesion = v === 'ficha' ? d?.sesiones.find((x) => x.id === s) : undefined;
  if (!d || !yo || leyendo) return <Cargando />;

  const props: VistaProps = { id, yo, d, cambiar, ir: (q) => router.push(`/admin/cliente/${id}${q}` as never) };
  switch (v) {
    case 'prep': return <Preparar {...props} />;
    case 'mentorias': return <Mentorias {...props} />;
    case 'ficha': return sesion
      ? <VerFicha key={sesion.id} {...props} sesion={sesion} revisar={revisar === '1'} />
      : <Paso titulo="Esa ficha no aparece."><Boton label="INTENTAR DE NUEVO" onPress={load} /></Paso>;
    case 'acuerdos': return <Acuerdos {...props} />;
    case 'como': return <ComoEsta {...props} />;
    case 'quien': return <QuienEs {...props} />;
    case 'cuenta': return <Cuenta {...props} />;
    // Al volver, «Su cuenta» se lee de nuevo: la copia guardada ya no sirve.
    case 'nivel': return <SuNivel id={id} yo={yo} nombre={primerNombre(d)} alCambiar={() => guardados.delete(id)} />;
    case 'puertas': return <SusPuertas id={id} nombre={primerNombre(d)} />;
    case 'permiso': return <SuPermiso id={id} yo={yo} nombre={primerNombre(d)} nombreCompleto={d.detalle.name} alCambiar={() => guardados.delete(id)} />;
    default: return <Portada {...props} />;
  }
}

interface VistaProps {
  id: string;
  yo: string;
  d: Datos;
  cambiar: (parte: Partial<Datos>) => void;
  ir: (query: string) => void;
}

const acuerdosDe = (d: Datos): Acuerdo[] =>
  juntarAcuerdos(d.sesiones, d.ejecucion.tasks.filter((t) => t.mentor_review_status !== 'rejected'), d.semanales);
const cuenta = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const primerNombre = (d: Datos) => d.detalle.name.trim().split(/\s+/)[0] || 'su perfil';

// ─── Portada ─────────────────────────────────────────────────────────────────
function Portada({ id, d, ir }: VistaProps) {
  const esAdmin = useAdminRole() === 'admin';
  const completo = useFullPanel();
  const router = useRouter();
  const [venta, setVenta] = useState<string | null>(null);
  useEffect(() => {
    if (!completo) return;
    let vivo = true;
    // Sin lectura no se muestra el renglón: nunca «no debe nada» por un fallo de red.
    fetchVentas().then((v) => { if (vivo) setVenta(ventaDelCliente(v, id, localDateKey(new Date()))); }).catch(() => {});
    return () => { vivo = false; };
  }, [completo, id]);
  const acuerdos = acuerdosDe(d);
  const hechos = acuerdos.filter((a) => a.hecho).length;
  const fichas = fichasDe(d.sesiones);
  return (
    <Paso
      titulo={`${d.detalle.name}.`}
      detalle={d.perfil?.preferred_language_style || d.perfil?.decision_style || 'Todavía no sabemos cómo le gusta que le hablen. Sale de sus primeras sesiones.'}
      pie={<Discreto label="Su cuenta" onPress={() => ir('?v=cuenta')} />}>
      <Boton label="PREPARAR LA MENTORÍA" onPress={() => ir('?v=prep')} />
      <Lista items={[
        { titulo: 'Sus mentorías', detalle: fichas.length ? cuenta(fichas.length, 'ficha', 'fichas') : 'Aún no hay ninguna', onPress: () => ir('?v=mentorias') },
        {
          titulo: 'Sus acuerdos',
          detalle: acuerdos.length ? `${cuenta(acuerdos.length - hechos, 'abierto', 'abiertos')}, ${cuenta(hechos, 'cumplido', 'cumplidos')}` : 'Aún no hay ninguno',
          onPress: () => ir('?v=acuerdos'),
        },
        { titulo: 'Cómo está', detalle: esAdmin ? comoEsta(d.checkIns).titulo : 'Lo que registra cada día', onPress: () => ir('?v=como') },
        { titulo: 'Quién es', detalle: d.perfil?.current_goal || 'Lo que sabemos de su vida y su negocio', onPress: () => ir('?v=quien') },
        ...(venta ? [{ titulo: 'Su compra', detalle: venta, onPress: () => router.push('/admin/tablero?v=cobros' as never) }] : []),
      ]} />
    </Paso>
  );
}

// ─── Preparar ────────────────────────────────────────────────────────────────
function Preparar({ id, d, cambiar }: VistaProps) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState(false);
  const acuerdos = acuerdosDe(d);
  const abiertos = acuerdos.filter((a) => !a.hecho).slice(0, 3);
  const hechos = acuerdos.filter((a) => a.hecho).slice(0, 3);
  // La misma semana que abre el escritorio con «Empezar la sesión».
  const semana = deskWeek(d.detalle.created_at || d.sesiones.map((x) => x.session_date ?? x.created_at).filter(Boolean).sort()[0], d.sesiones);
  const nuevo = !d.briefing && d.resumenes.length === 0 && d.sesiones.length === 0;
  const b = d.briefing ?? (nuevo ? firstSessionBriefing(id, d.detalle.name) : null);
  const preguntas = [...(b?.challenge_points ?? []), ...(b?.open_loops ?? []), ...(b?.suggested_mentorship_topics ?? []), ...d.ejecucion.prep?.top_questions ?? []]
    .filter((x, i, a) => x && a.indexOf(x) === i);

  const sesion = armarSesion({
    primera: d.sesiones.length === 0 && d.resumenes.length === 0, semana, temas: temasDe(d.resumenes), abiertos: abiertos.map((a) => a.texto), preguntas,
    proxima: d.resumenes[0]?.suggested_next_focus,
  });
  const cuidado = (d.perfil?.current_risks ?? []).slice(0, 2).join('\n\n');

  const actualizar = async () => {
    setOcupado(true); setError(false);
    const { generateAdminBriefing } = await import('@/lib/memorySummarizer');
    const r = ENV.aiProxyUrl ? await generateAdminBriefing(id, { userName: d.detalle.name }).catch(() => null) : null;
    if (r) cambiar({ briefing: r }); else setError(true);
    setOcupado(false);
  };
  return (
    <Paso
      titulo="Antes de entrar."
      detalle={b?.summary}
      pie={<Discreto label="Preguntarle a la IA" onPress={() => router.push(`/admin/mentor/${id}?v=ia` as never)} />}>
      <Partes partes={[
        ['Quedó en', abiertos.map((a) => a.texto).join('\n') || 'No tiene acuerdos abiertos.'],
        ['Lo que hizo', hechos.map((a) => a.texto).join('\n') || 'Aún no ha marcado nada como cumplido.'],
        ['Pregúntale', soloPreguntas(preguntas)[0] || '¿Qué cambió desde la última vez que hablamos?'],
      ]} />
      <Boton label="EMPEZAR LA SESIÓN" onPress={() => router.push(`/admin/mentor/${id}` as never)} />
      <Pliegue titulo="La sesión, paso a paso" abierto>
        {!!cuidado && <Partes partes={[['Con qué tener cuidado', cuidado]]} />}
        {sesion.map((m, n) => (
          <View key={m.titulo}>
            <Partes voz partes={[[`${n + 1}. ${m.titulo} · ${m.minutos} min`, m.decir]]} />
            {!!m.nota && <Nota>{`Para ti, no se lee: ${m.nota}`}</Nota>}
          </View>
        ))}
      </Pliegue>
      <Pliegue titulo="Más preguntas">
        {preguntas.length > 1 && <Partes partes={[['También puedes preguntarle', preguntas.slice(1, 8).join('\n\n')]]} />}
        {error && <Nota error>La IA no respondió. Inténtalo de nuevo.</Nota>}
        <Discreto label={ocupado ? 'Preparando…' : 'Prepararlas de nuevo con la IA'} disabled={ocupado} onPress={actualizar} />
        {d.sesiones.length === 0
          ? <Discreto label="La primera sesión, palabra por palabra" onPress={() => router.push('/admin/fabrica?u=primera&i=0' as never)} />
          : semana <= SEMANAS.length && (
            <Discreto
              label={`Guía de la semana ${semana}: ${SEMANAS[semana - 1]!.nombre.toLowerCase()}`}
              onPress={() => router.push(`/admin/fabrica?u=semana&i=${semana - 1}` as never)}
            />
          )}
      </Pliegue>
      <Discreto label="Un momento difícil" onPress={() => router.push('/admin/fabrica?u=dificil' as never)} />
    </Paso>
  );
}

// ─── Mentorías ───────────────────────────────────────────────────────────────
function Mentorias({ id, d, ir }: VistaProps) {
  const router = useRouter();
  const fichas = fichasDe(d.sesiones);
  return (
    <Paso
      titulo="Sus mentorías."
      detalle={fichas.length ? null : 'La primera ficha aparece cuando escribas o pegues una sesión.'}
      pie={<Discreto label="Escribir una sesión" onPress={() => router.push(`/admin/mentor/${id}` as never)} />}>
      <Lista items={fichas.map((x) => {
        const f = armarFicha(x, d.digests.find((g) => g.session_id === x.id), resumenDeSesion(x, d.resumenes), null);
        return {
          key: x.id,
          titulo: tituloDeSesion(x),
          detalle: porAprobar(x) ? 'Falta aprobarla' : f.resumen || f.hablado.split('\n')[0] || f.notas.split('\n')[0],
          onPress: () => ir(`?v=ficha&s=${x.id}`),
        };
      })} />
    </Paso>
  );
}

/** Se monta al desplegar: la transcripción pesa y casi nunca se abre. */
function NotasYGrabacion({ sesionId, notas }: { sesionId: string; notas: string }) {
  const [texto, setTexto] = useState<string | null | undefined>(undefined);
  useEffect(() => { fetchTranscriptOfSession(sesionId).then(setTexto); }, [sesionId]);
  return (
    <Partes partes={[
      ['Notas', notas],
      ['Grabación', texto === undefined ? 'Buscándola…' : texto || 'Esta sesión no tiene grabación.'],
    ]} />
  );
}

function VerFicha({ id, yo, d, cambiar, sesion, revisar }: VistaProps & { sesion: AdminMentorshipSession; revisar: boolean }) {
  const router = useRouter();
  const digest = d.digests.find((g) => g.session_id === sesion.id);
  const resumen = resumenDeSesion(sesion, d.resumenes);
  const f = armarFicha(sesion, digest, resumen, d.mentor);
  const [modo, setModo] = useState<'ver' | 'corregir' | 'listo'>('ver');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const plan = itemsDelPlan(sesion);
  const pendiente = porAprobar(sesion);

  const guardarPlan = async (items: ReturnType<typeof itemsDelPlan>) => {
    const r = await adminUpdateActionPlan({ adminId: yo, userId: id, sessionId: sesion.id, actionPlan: items });
    if (r.success) cambiar({ sesiones: d.sesiones.map((x) => (x.id === sesion.id ? { ...x, action_plan: items } : x)) });
    return r.success;
  };
  const aprobar = async () => {
    setOcupado(true); setError(null);
    const ok = !pendiente || await guardarPlan(aprobarPlan(plan));
    setOcupado(false);
    if (ok) setModo('listo'); else setError('No se guardó. Inténtalo de nuevo.');
  };
  // Las grabaciones llegan con resumen y acuerdos, pero sin el reparto completo.
  const completar = async () => {
    setOcupado(true); setError(null);
    const { summarizeMentorNotes } = await import('@/lib/memorySummarizer');
    const texto = (await fetchTranscriptOfSession(sesion.id)) || sesion.notes || '';
    const r = await summarizeMentorNotes(id, texto, {
      sessionId: sesion.id, week: sesion.week, userName: d.detalle.name, resumen,
    });
    if (r) {
      if (r.digest.commitments.length) await guardarPlan(mergeAutoPlan(plan, r.digest.commitments, sesion.week) as typeof plan);
      cambiar({
        digests: [...d.digests.filter((g) => g.session_id !== sesion.id), { session_id: sesion.id, user_id: id, week: sesion.week, ...r.digest }],
        resumenes: await fetchLatestSummaries(id, 60),
      });
    } else setError('La IA no pudo leer esta sesión. Puedes llenarla con «Corregir algo».');
    setOcupado(false);
  };

  if (modo === 'listo') {
    return (
      <Paso volver={false} titulo="Listo." detalle={plan.length ? 'Sus acuerdos ya están en su app.' : 'La ficha quedó guardada.'}>
        <Boton label={`VOLVER A ${primerNombre(d).toUpperCase()}`} onPress={() => router.replace(`/admin/cliente/${id}` as never)} />
      </Paso>
    );
  }
  if (modo === 'corregir') {
    return (
      <Corregir
        ficha={f}
        volver={() => setModo('ver')}
        guardar={async (e) => {
          const items = planCorregido(plan, e.compromisos, sesion.week);
          const hablado = lineas(e.hablado);
          const nuevoDigest: SessionDigestRow = {
            session_id: sesion.id, user_id: id, week: sesion.week,
            summary: f.resumen, talked: hablado, improve: lineas(e.descubrio), commitments: items.map((x) => x.text),
          };
          const nuevoResumen = {
            ...resumen, user_id: id,
            source_type: resumen?.source_type ?? 'mentorship' as const, source_id: resumen?.source_id ?? sesion.id,
            summary: f.resumen || hablado.join('. '),
            key_topics: resumen?.key_topics?.length ? resumen.key_topics : hablado.slice(0, 5),
            commitments: nuevoDigest.commitments, unresolved_questions: lineas(e.pendiente),
            emotional_tone: e.tono.trim(), suggested_next_focus: e.proxima.trim(),
            created_at: resumen?.created_at ?? sesion.created_at,
          };
          const [a, b, c] = await Promise.all([upsertSessionDigest(nuevoDigest), insertSummary(nuevoResumen, true), guardarPlan(items)]);
          if (!a || !b || !c) return false;
          cambiar({
            sesiones: d.sesiones.map((x) => (x.id === sesion.id ? { ...x, action_plan: items } : x)),
            digests: [...d.digests.filter((g) => g.session_id !== sesion.id), nuevoDigest],
            resumenes: [nuevoResumen, ...d.resumenes.filter((r) => r !== resumen)],
          });
          setModo('ver');
          return true;
        }}
      />
    );
  }
  const puedeCompletar = !digest && !!ENV.aiProxyUrl && f.notas.length >= 40;
  return (
    <Paso
      titulo={`${tituloDeSesion(sesion)}.`}
      detalle={revisar || pendiente ? 'Léela antes de aprobarla.' : null}
      pie={
        <>
          <Discreto label="Corregir algo" onPress={() => setModo('corregir')} />
          {puedeCompletar && <Discreto label={ocupado ? 'Completando…' : 'Completarla con la IA'} disabled={ocupado} onPress={completar} />}
        </>
      }>
      <Partes partes={[
        ['De qué se habló', f.hablado], ['Qué descubrió', f.descubrio],
        ['A qué se comprometió', f.compromisos], ['Qué quedó pendiente', f.pendiente],
      ]} />
      {error && <Nota error>{error}</Nota>}
      {(revisar || pendiente) && <Boton label="APROBAR LA FICHA" busy={ocupado} onPress={aprobar} />}
      <Pliegue titulo="Ver la ficha completa">
        <Partes partes={[
          ['Fecha, semana y mentor', f.fecha], ['Cómo llegó y cómo se fue', f.tono],
          ['Para la próxima', f.proxima], ['En resumen', f.resumen],
        ]} />
        <Pliegue titulo="Notas y grabación"><NotasYGrabacion sesionId={sesion.id} notas={f.notas} /></Pliegue>
      </Pliegue>
    </Paso>
  );
}

function Corregir({ ficha, volver, guardar }: { ficha: Ficha; volver: () => void; guardar: (f: Ficha) => Promise<boolean> }) {
  const [e, setE] = useState(ficha);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState(false);
  const campo = (label: string, k: keyof Ficha) => (
    <Campo label={label} multiline value={e[k]} onChangeText={(t) => setE((x) => ({ ...x, [k]: t }))} />
  );
  return (
    <Paso volver={volver} titulo="Corregir la ficha." detalle="Una idea por renglón.">
      {campo('De qué se habló', 'hablado')}
      {campo('Qué descubrió', 'descubrio')}
      {campo('A qué se comprometió', 'compromisos')}
      {campo('Qué quedó pendiente', 'pendiente')}
      {campo('Cómo llegó y cómo se fue', 'tono')}
      {campo('Para la próxima', 'proxima')}
      <Nota>Si después cambias el texto de la sesión, la IA vuelve a llenar la ficha.</Nota>
      {error && <Nota error>No se guardó todo. Inténtalo de nuevo; lo que escribiste sigue aquí.</Nota>}
      <Boton
        label="GUARDAR"
        busy={ocupado}
        onPress={async () => {
          setOcupado(true); setError(false);
          const ok = await guardar(e).catch(() => false);
          if (!ok) { setError(true); setOcupado(false); }
        }}
      />
    </Paso>
  );
}

// ─── Acuerdos ────────────────────────────────────────────────────────────────
function Acuerdos({ id, yo, d, cambiar }: VistaProps) {
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const todos = acuerdosDe(d);

  const marcar = async (a: Acuerdo) => {
    if (ocupado) return;
    setOcupado(a.key); setError(false);
    const hecho = !a.hecho;
    const ahora = hecho ? new Date().toISOString() : null;
    let sesiones = d.sesiones, tasks = d.ejecucion.tasks, semanales = d.semanales, ok = true;
    for (const o of a.origenes) {
      if (o.tipo === 'plan') {
        const actual = sesiones.find((x) => x.id === o.sesion);
        if (!actual) continue;
        const items = itemsDelPlan(actual).map((x, i) => (i === o.indice ? { ...x, done: hecho } : x));
        const r = await adminUpdateActionPlan({ adminId: yo, userId: id, sessionId: o.sesion, actionPlan: items });
        if (r.success) sesiones = sesiones.map((x) => (x.id === o.sesion ? { ...x, action_plan: items } : x)); else ok = false;
      } else if (o.tipo === 'tarea') {
        const parche = { status: hecho ? 'completed' as const : 'in_progress' as const, completed_at: ahora };
        if (await updateTask(o.id, parche)) tasks = tasks.map((t) => (t.id === o.id ? { ...t, ...parche } : t)); else ok = false;
      } else {
        const r = await adminToggleMentorshipTask({ adminId: yo, userId: id, taskId: o.id, completed: hecho });
        if (r.success) semanales = semanales.map((t) => (t.id === o.id ? { ...t, completed: hecho, completed_at: ahora } : t)); else ok = false;
      }
    }
    cambiar({ sesiones, semanales, ejecucion: { ...d.ejecucion, tasks } });
    setError(!ok);
    setOcupado(null);
  };
  const filas = (xs: Acuerdo[]) => (
    <Marcar items={xs.map((a) => ({ key: a.key, titulo: a.texto, detalle: a.cuando, hecho: a.hecho, busy: ocupado === a.key, onPress: () => { void marcar(a); } }))} />
  );
  const abiertos = todos.filter((a) => !a.hecho);
  const hechos = todos.filter((a) => a.hecho);
  return (
    <Paso
      titulo="Sus acuerdos."
      detalle={abiertos.length ? 'Toca uno cuando lo cumpla.' : hechos.length ? 'Cumplió todo lo que tenía abierto.' : 'Salen de cada sesión, al aprobar la ficha.'}>
      {error && <Nota error>No se guardó. Inténtalo de nuevo.</Nota>}
      {filas(abiertos.slice(0, 6))}
      {abiertos.length > 6 && <Pliegue titulo={`Ver los otros ${abiertos.length - 6}`}>{filas(abiertos.slice(6))}</Pliegue>}
      {hechos.length > 0 && <Pliegue titulo={`Ver los cumplidos (${hechos.length})`}>{filas(hechos)}</Pliegue>}
    </Paso>
  );
}

// ─── Cómo está ───────────────────────────────────────────────────────────────
function ComoEsta({ id, d }: VistaProps) {
  const esAdmin = useAdminRole() === 'admin';
  const c = comoEsta(d.checkIns);
  const n = (x: number) => `${x.toFixed(1).replace('.', ',')} de 10`;
  // Es dato de salud: la base no se lo abre a un mentor. Se dice, no se finge que no registró.
  if (!esAdmin) return <Paso titulo="Su registro diario es privado." detalle="Solo lo ve administración. Empieza la sesión preguntándole cómo viene." />;
  return (
    <Paso titulo={c.titulo} detalle={c.detalle}>
      <Pliegue titulo="Ver sus datos">
        {c.promedio && (
          <Partes partes={[
            ['Sueño', n(c.promedio.sleep)], ['Energía', n(c.promedio.energy)],
            ['Claridad', n(c.promedio.clarity)], ['Estrés', n(c.promedio.stress)],
          ]} />
        )}
        <TrackingCalendar userId={id} />
      </Pliegue>
    </Paso>
  );
}

// ─── Quién es ────────────────────────────────────────────────────────────────
function QuienEs({ id, yo, d, cambiar }: VistaProps) {
  const router = useRouter();
  const esAdmin = useAdminRole() === 'admin';
  const [ocupado, setOcupado] = useState(false);
  const p = d.perfil;
  const lista = (xs?: string[]) => (xs ?? []).join('\n');
  return (
    <Paso
      titulo="Quién es."
      detalle={p?.identity_summary || 'Aún no lo conocemos bien. Se va llenando con cada sesión.'}
      pie={<Discreto label="Ver los tipos de cliente" onPress={() => router.push('/admin/fabrica?u=guion' as never)} />}>
      <Partes partes={[
        ['Qué busca', p?.current_goal || p?.transformation_goal],
        ['Qué lo frena', lista(p?.recurring_blockers)],
        ['Con qué tener cuidado', lista(p?.current_risks)],
      ]} />
      <Pliegue titulo="Lo que Norman recuerda">
        <Partes partes={[
          ['Su negocio', p?.business_context], ['Patrones', lista(p?.emotional_patterns)],
          ['Logros recientes', lista(p?.recent_wins)], ['En qué enfocarse', p?.mentorship_focus],
        ]} />
        <ConversationTimeline summaries={d.resumenes.slice(0, 8)} variant="admin" />
      </Pliegue>
      {esAdmin && (
        <Pliegue titulo={`Notas del equipo (${d.notas.length})`}>
          <AdminNotesCard
            notes={d.notas}
            busy={ocupado}
            onAdd={async (nota) => {
              setOcupado(true);
              if (await addAdminNote(id, yo, nota)) cambiar({ notas: await fetchAdminNotes(id) });
              else showAlert('No se guardó la nota', 'Inténtalo de nuevo.');
              setOcupado(false);
            }}
          />
        </Pliegue>
      )}
    </Paso>
  );
}

// ─── Su cuenta ───────────────────────────────────────────────────────────────
function Contrasena({ id, yo, nombre }: { id: string; yo: string; nombre: string }) {
  const [actual, setActual] = useState<Awaited<ReturnType<typeof getTeamPassword>> | undefined>(undefined);
  const [nueva, setNueva] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { getTeamPassword(id).then(setActual); }, [id]);
  return (
    <>
      <Partes partes={[['La que tiene ahora', actual === undefined ? 'Buscándola…'
        : actual.password ? `${actual.password}\nLa puso el equipo${actual.setAt ? ` el ${formatDay(actual.setAt)}` : ''}. Deja de verse cuando ${nombre} ponga la suya.`
        : `${nombre} eligió su propia contraseña: no se puede ver.`]]} />
      <Campo label="Contraseña nueva" ayuda="Mínimo 8 caracteres." value={nueva} onChangeText={setNueva} autoCapitalize="none" autoCorrect={false} autoComplete="off" />
      <Boton
        label="PONER ESTA CONTRASEÑA"
        busy={ocupado}
        disabled={nueva.length < 8}
        onPress={async () => {
          setOcupado(true);
          const r = await setUserPassword({ adminId: yo, userId: id, password: nueva });
          setOcupado(false);
          if (!r.success) { showAlert('No se pudo cambiar', r.error ?? 'Inténtalo de nuevo.'); return; }
          setActual({ password: nueva, setAt: new Date().toISOString() }); setNueva('');
          showAlert('Contraseña cambiada', `${nombre} ya puede entrar con ella. Compártela por un canal privado.`);
        }}
      />
    </>
  );
}

function Cuenta({ id, yo, d, cambiar, ir }: VistaProps) {
  const router = useRouter();
  const esAdmin = useAdminRole() === 'admin';
  const completo = useFullPanel();
  const [otroCorreo, setOtroCorreo] = useState('');
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean } | null>(null);
  const { name: nombre, email, memberships = [] } = d.detalle;
  const activas = memberships.filter((m) => m.status === 'active');
  const nivel = actualDe(memberships);
  const libre = activas.some((m) => !m.expires_at);
  const vence = libre ? undefined : [...activas].sort((a, b) => new Date(b.expires_at!).getTime() - new Date(a.expires_at!).getTime())[0];

  const renovar = () => {
    if (!vence) return;
    const hasta = nuevaFechaDeAcceso(vence.expires_at);
    showAlert(`Renovar a ${nombre}`, `Suma 30 días: su acceso queda hasta el ${formatDay(hasta)}.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Renovar',
        onPress: async () => {
          const r = await extendMembership({ membershipId: vence.id, userId: id, newExpiresAt: hasta, adminId: yo });
          if (r.success) cambiar({ detalle: { ...d.detalle, memberships: memberships.map((m) => (m.id === vence.id ? { ...m, expires_at: hasta } : m)) } });
          setAviso(r.success ? { texto: `Listo. Tiene acceso hasta el ${formatDay(hasta)}.` } : { texto: 'No se renovó. Inténtalo de nuevo.', error: true });
        },
      },
    ]);
  };
  const enviarEnlace = (correo: string) => {
    if (!correo) { setAviso({ texto: 'No tiene correo guardado. Escríbelo abajo, en «Enviar el enlace a otro correo».', error: true }); return; }
    showAlert('Enviar enlace', `Le llega un correo a ${correo} para que ponga su contraseña.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Enviar',
        onPress: async () => {
          const r = await sendPasswordRecovery({ adminId: yo, userId: id, email: correo });
          setAviso(r.success ? { texto: `Enlace enviado a ${correo}. Caduca en 1 hora; que revise el correo no deseado.` } : { texto: r.error ?? 'No se envió. Inténtalo de nuevo.', error: true });
        },
      },
    ]);
  };
  // El servidor solo deja a un SuperAdmin o al mentor asignado.
  const eliminar = () => showAlert(
    'Eliminar perfil',
    `Se borra para siempre la cuenta de ${nombre}: acceso, check-ins, mentorías, notas y datos de salud. No se puede deshacer.`,
    [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          const r = await deleteUserProfile({ adminId: yo, userId: id });
          if (!r.success) { showAlert('No se pudo eliminar', r.error ?? 'Inténtalo de nuevo.'); return; }
          guardados.delete(id);
          router.replace('/admin/clientes' as never);
        },
      },
    ],
  );
  const acceso = vence && `${new Date(vence.expires_at!).getTime() < Date.now() ? 'Venció' : 'Vence'} el ${formatDay(vence.expires_at)}. Toca para renovar`;
  return (
    <Paso titulo="Su cuenta." detalle={esAdmin ? email || null : null}>
      {aviso && <Nota error={aviso.error}>{aviso.texto}</Nota>}
      {esAdmin && (
        <Lista items={[
          ...(completo ? [{ titulo: 'Su nivel', detalle: [nombreDelNivel(nivel), nivel && !vence && hastaCuando(nivel)].filter(Boolean).join('. '), onPress: () => ir('?v=nivel') }] : []),
          ...(vence ? [{ titulo: 'Acceso', detalle: acceso, onPress: renovar }] : []),
          { titulo: 'Contraseña', detalle: 'Enviarle un enlace para poner una nueva', onPress: () => enviarEnlace(email) },
          ...(completo ? [{ titulo: 'Quién lo atiende', detalle: d.mentor ?? 'Sin mentor', onPress: () => router.push(`/admin/equipo?c=${id}` as never) }] : []),
        ]} />
      )}
      {esAdmin && (
        <Pliegue titulo="Enviar el enlace a otro correo">
          <Campo label="Correo con el que entra" value={otroCorreo} onChangeText={setOtroCorreo} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
          <Discreto label="Enviar el enlace" disabled={!otroCorreo.includes('@')} onPress={() => enviarEnlace(otroCorreo.trim())} />
        </Pliegue>
      )}
      {esAdmin && <Pliegue titulo="Ponerle una contraseña yo mismo"><Contrasena id={id} yo={yo} nombre={primerNombre(d)} /></Pliegue>}
      <Pliegue titulo="Más opciones">
        {completo && (
          <Lista items={[
            { titulo: 'Qué puede abrir', detalle: 'Cada espacio de la app, abierto o cerrado, y sus cambios', onPress: () => ir('?v=puertas') },
            { titulo: 'Su permiso', detalle: 'Qué puede abrir del panel del equipo', onPress: () => ir('?v=permiso') },
            { titulo: 'Todo el detalle', detalle: 'Cursos, rol, historial y lo que hace en la app', onPress: () => router.push(`/admin/usuarios/${id}` as never) },
          ]} />
        )}
        <Discreto peligro label="Eliminar su cuenta" onPress={eliminar} />
      </Pliegue>
    </Paso>
  );
}
