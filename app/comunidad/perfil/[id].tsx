/** Perfil público MÍNIMO: nombre, foto, etiqueta y racha. Nunca puntajes, salud ni actividad. */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

import { Avatar } from '@/components/Avatar';
import { ReportReasonSheet } from '@/components/circle';
import { Aviso, Discreto, SinDatos, useCarga } from '@/components/circulo-piezas';
import { BotonOro, Fila, Pantalla, Pliegue } from '@/components/pantalla';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { acceptConnection, fetchConnectionWith, fetchPublicProfile, removeConnection, reportTarget, requestConnection } from '@/lib/circle';
import { connectionStateFor } from '@/lib/circleLogic';
import { showAlert } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';

export default function PerfilPublicoScreen() {
  const router = useRouter();
  const { userId } = useLifeFlow();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = (Array.isArray(params.id) ? params.id[0] : params.id) ?? '';
  const [ocupado, setOcupado] = useState(false);
  const [reportando, setReportando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean } | null>(null);
  const soyYo = userId === id;
  const { d, falla, cargar } = useCarga(useCallback(async () => {
    const [perfil, conexion] = await Promise.all([fetchPublicProfile(id), userId && userId !== id ? fetchConnectionWith(userId, id) : null]);
    return { perfil, conexion };
  }, [id, userId]));
  if (!d) return <SinDatos meta="PERFIL" falla={falla} otra={cargar} />;
  const p = d.perfil;
  if (!p) return <Pantalla meta="PERFIL" title="No está disponible." sub="Este miembro ya no aparece en la comunidad." />;

  const estado = connectionStateFor(userId ?? '', d.conexion);
  const conectar = async () => {
    if (!userId || ocupado) return;
    setOcupado(true); setAviso(null);
    const r = estado === 'none' ? await requestConnection(userId, id)
      : estado === 'pending_received' ? await acceptConnection(d.conexion!.id) : await removeConnection(d.conexion!.id);
    if (r.success) await cargar(); else setAviso({ texto: r.error ?? 'No se guardó. Inténtalo de nuevo.', error: true });
    setOcupado(false);
  };
  const escribir = () => router.push({ pathname: '/comunidad/chat/[id]', params: { id, name: p.name } } as never);
  const bloquear = () => showAlert('Bloquear miembro', `No verás más el contenido de ${p.name}. ¿Continuar?`, [
    { text: 'Cancelar', style: 'cancel' },
    {
      text: 'Bloquear', style: 'destructive',
      onPress: async () => {
        const { error } = await (supabase as any).from('user_blocks').insert({ blocker_id: userId, blocked_id: id });
        if (error) setAviso({ texto: 'No pudimos bloquear. Inténtalo de nuevo.', error: true }); else router.back();
      },
    },
  ]);
  const reportar = async (motivo: string) => {
    setReportando(false);
    if (!userId) return;
    const r = await reportTarget(userId, 'user', id, motivo);
    setAviso(r.success ? { texto: 'Gracias. Lo revisará el equipo.' } : { texto: r.error ?? 'No se envió el reporte. Inténtalo de nuevo.', error: true });
  };
  const hero = soyYo ? undefined
    : estado === 'accepted' || estado === 'pending_sent' ? <BotonOro label="ESCRIBIRLE" onPress={escribir} />
      : <BotonOro label={estado === 'none' ? 'CONECTAR' : 'ACEPTAR LA SOLICITUD'} disabled={ocupado} onPress={() => { void conectar(); }} />;
  return (
    <Pantalla meta="PERFIL" title={p.name} sub={estado === 'accepted' ? 'Están conectados.' : estado === 'pending_sent' ? 'Tu solicitud está enviada.' : undefined}
      viva={<Avatar id={p.user_id} name={p.name} uri={p.avatar_url ?? undefined} size={112} />} hero={hero}>
      {aviso && <Aviso error={aviso.error}>{aviso.texto}</Aviso>}
      {!!p.tier && <Fila label="ETIQUETA" value={p.tier} />}
      {!!p.streak && p.streak > 0 && <Fila label="RACHA" value={`${p.streak} ${p.streak === 1 ? 'día' : 'días'}`} />}
      {!soyYo && (estado === 'none' || estado === 'pending_received') && <Fila label="MENSAJE" value="Escribirle" onPress={escribir} />}
      {!soyYo && (
        <Pliegue label="MÁS" last>
          {estado === 'accepted' && <Discreto label="Deshacer la conexión" disabled={ocupado} onPress={() => { void conectar(); }} />}
          {estado === 'pending_sent' && <Discreto label="Cancelar mi solicitud" disabled={ocupado} onPress={() => { void conectar(); }} />}
          <Discreto label={`Reportar a ${p.name}`} onPress={() => setReportando(true)} />
          <Discreto peligro label={`Bloquear a ${p.name}`} onPress={bloquear} />
        </Pliegue>
      )}
      <ReportReasonSheet visible={reportando} title={`¿Por qué reportas a ${p.name}?`} onPick={(m) => { void reportar(m); }} onClose={() => setReportando(false)} />
    </Pantalla>
  );
}
