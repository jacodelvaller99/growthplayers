/** Un evento: cuándo, dónde y si vas. Quien lo creó puede cancelarlo; cualquiera puede reportarlo (App Store 1.2). */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking } from 'react-native';

import { ReportReasonSheet } from '@/components/circle';
import { Aviso, Discreto, Opciones, Renglon, SinDatos, Titulo, useCarga } from '@/components/circulo-piezas';
import { Fila, Pantalla, Pliegue } from '@/components/pantalla';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { cancelEvent, fetchAttendees, fetchBlockedIds, fetchEvent, fetchMyRsvps, reportTarget, setRsvp } from '@/lib/circle';
import { canManageEvent, eventCapacityState, formatEventDate, type RsvpStatus } from '@/lib/circleLogic';
import { showAlert } from '@/lib/confirm';

const OPCIONES = [{ valor: 'going', texto: 'Voy' }, { valor: 'maybe', texto: 'Tal vez' }, { valor: 'declined', texto: 'No voy' }] as const satisfies readonly { valor: RsvpStatus; texto: string }[];

export default function EventoScreen() {
  const router = useRouter();
  const { userId } = useLifeFlow();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = (Array.isArray(params.id) ? params.id[0] : params.id) ?? '';
  const [ocupado, setOcupado] = useState(false);
  const [reportando, setReportando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean } | null>(null);
  const { d, setD, falla, cargar } = useCarga(useCallback(async () => {
    const [evento, asistentes, mias, bloqueados] = await Promise.all([fetchEvent(id), fetchAttendees(id), fetchMyRsvps(userId ?? null), fetchBlockedIds(userId ?? null)]);
    return { evento, asistentes: asistentes.filter((a) => !bloqueados.has(a.user_id)), mia: mias.find((r) => r.event_id === id)?.status };
  }, [id, userId]));
  if (!d) return <SinDatos meta="EVENTO" falla={falla} otra={cargar} />;
  const e = d.evento;
  if (!e) return <Pantalla meta="EVENTO" title="Este evento ya no existe." />;

  const cancelado = e.status === 'cancelled';
  const lleno = eventCapacityState(e) === 'full';
  const van = d.asistentes.filter((a) => a.status === 'going');
  const talVez = d.asistentes.filter((a) => a.status === 'maybe').length;
  // El lugar lo escribe un miembro: solo se abre si es un enlace web.
  const enlace = e.location_type === 'virtual' && /^https?:\/\//i.test(e.location_text ?? '') ? e.location_text! : null;

  const responder = async (status: RsvpStatus) => {
    if (!userId || ocupado || status === d.mia) return;
    if (status === 'going' && lleno) { setAviso({ texto: 'El cupo ya está lleno.', error: true }); return; }
    setOcupado(true); setAviso(null);
    const antes = d;
    setD({ ...d, mia: status });
    const r = await setRsvp(userId, id, status);
    if (r.success) await cargar(); else { setD(antes); setAviso({ texto: r.error ?? 'No se guardó tu respuesta. Inténtalo de nuevo.', error: true }); }
    setOcupado(false);
  };
  const cancelar = () => showAlert('Cancelar evento', 'Quienes iban lo verán como cancelado. ¿Continuar?', [
    { text: 'Volver', style: 'cancel' },
    {
      text: 'Cancelar evento', style: 'destructive',
      onPress: async () => {
        const r = await cancelEvent(id);
        if (r.success) await cargar(); else setAviso({ texto: r.error ?? 'No se canceló. Inténtalo de nuevo.', error: true });
      },
    },
  ]);
  const reportar = async (motivo: string) => {
    setReportando(false);
    if (!userId) return;
    const r = await reportTarget(userId, 'event', id, motivo);
    setAviso(r.success ? { texto: 'Gracias. Lo revisará el equipo.' } : { texto: 'No se envió el reporte. Inténtalo de nuevo.', error: true });
  };
  return (
    <Pantalla meta="EVENTO" metaRight={cancelado ? 'CANCELADO' : undefined} title={e.title} sub={e.description || undefined} onRefresh={cargar}>
      {!cancelado && <Opciones label="¿Vas?" opciones={OPCIONES} valor={d.mia} elegir={(v) => { void responder(v); }} disabled={ocupado} />}
      {aviso && <Aviso error={aviso.error}>{aviso.texto}</Aviso>}
      <Fila label="CUÁNDO" value={`${formatEventDate(e.starts_at, e.timezone)}, ${e.duration_minutes} min`} />
      <Fila label="DÓNDE" value={enlace ? 'Entrar a la llamada' : e.location_text || 'Por confirmar'}
        onPress={enlace ? () => { Linking.openURL(enlace).catch(() => setAviso({ texto: 'No se pudo abrir el enlace.', error: true })); } : undefined} />
      {e.capacity != null && <Fila label="CUPO" value={lleno ? `Lleno, ${e.capacity} personas` : `${e.going_count} de ${e.capacity}`} />}
      <Pliegue label="MÁS" last>
        {canManageEvent(userId ?? null, e, false) && !cancelado && <Discreto peligro label="Cancelar el evento" onPress={cancelar} />}
        <Discreto label="Reportar este evento" onPress={() => setReportando(true)} />
      </Pliegue>
      <Titulo>{van.length ? `Van ${van.length}` : 'Nadie ha confirmado'}</Titulo>
      {van.map((a) => <Renglon key={a.user_id} titulo={a.name} persona={{ id: a.user_id, avatar: a.avatar }} onPress={a.user_id === userId ? undefined : () => router.push(`/comunidad/perfil/${a.user_id}` as never)} />)}
      {talVez > 0 && <Aviso>{`${talVez} más ${talVez === 1 ? 'dijo' : 'dijeron'} tal vez.`}</Aviso>}
      <ReportReasonSheet visible={reportando} title="¿Por qué reportas este evento?" onPick={(m) => { void reportar(m); }} onClose={() => setReportando(false)} />
    </Pantalla>
  );
}
