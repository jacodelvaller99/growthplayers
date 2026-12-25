/**
 * Un espacio: su muro y sus eventos. Moderación como en la plaza (App Store 1.2):
 * filtro al publicar, reportar publicación o espacio, y bloquear a quien publica.
 */
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { CommentSheet, EmojiReactionBar, ReportReasonSheet } from '@/components/circle';
import { Aviso, Campo, Discreto, Renglon, SinDatos, Titulo, useCarga } from '@/components/circulo-piezas';
import { BotonOro, Pantalla, Pliegue } from '@/components/pantalla';
import { Fonts, palette } from '@/constants/theme';
import { containsBannedContent } from '@/data/moderation';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import {
  fetchBlockedIds, fetchEvents, fetchMyMemberships, fetchNamesFor, fetchReactionsFor, fetchSpace,
  joinSpace, leaveSpace, removePostReaction, reportTarget, setPostReaction,
} from '@/lib/circle';
import { formatEventDate, groupReactions, isUpcoming, type PostReaction } from '@/lib/circleLogic';
import { showAlert } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';

const db: any = supabase;
interface Publicacion { id: string; user_id: string; content: string; comments_count: number; created_at: string; autor: string; avatar: string | null }

function hace(iso: string): string {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  return min < 1440 ? `hace ${Math.floor(min / 60)} h` : `hace ${Math.floor(min / 1440)} d`;
}

async function leerMuro(espacio: string, bloqueados: Set<string>): Promise<{ muro: Publicacion[]; reacciones: PostReaction[] }> {
  const { data } = await db.from('community_posts').select('id, user_id, content, comments_count, created_at')
    .eq('space_id', espacio).order('created_at', { ascending: false }).limit(80).throwOnError();
  const filas = ((data ?? []) as any[]).filter((p) => !bloqueados.has(p.user_id));
  const [nombres, reacciones] = await Promise.all([fetchNamesFor(filas.map((p) => p.user_id)), fetchReactionsFor(filas.map((p) => p.id))]);
  return {
    muro: filas.map((p) => ({ ...p, comments_count: p.comments_count ?? 0, autor: nombres[p.user_id]?.name ?? 'Miembro', avatar: nombres[p.user_id]?.avatar ?? null })),
    reacciones,
  };
}

export default function EspacioScreen() {
  const router = useRouter();
  const { userId } = useLifeFlow();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = (Array.isArray(params.id) ? params.id[0] : params.id) ?? '';
  const [ocupado, setOcupado] = useState(false);
  const [texto, setTexto] = useState('');
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean } | null>(null);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [comentarios, setComentarios] = useState<string | null>(null);
  const [reporta, setReporta] = useState<{ tipo: 'post' | 'space'; id: string } | null>(null);
  const { d, setD, falla, cargar } = useCarga(useCallback(async () => {
    const [espacio, mias, eventos, bloqueados] = await Promise.all([fetchSpace(id), fetchMyMemberships(userId ?? null), fetchEvents(id), fetchBlockedIds(userId ?? null)]);
    const ahora = new Date();
    return {
      espacio, soy: mias.some((m) => m.space_id === id),
      eventos: eventos.filter((e) => isUpcoming(e, ahora) && !bloqueados.has(e.created_by)).slice(0, 3),
      ...(await leerMuro(id, bloqueados)),
    };
  }, [id, userId]));
  if (!d) return <SinDatos meta="ESPACIO" falla={falla} otra={cargar} />;
  const x = d.espacio;
  if (!x) return <Pantalla meta="ESPACIO" title="Ya no está." sub="Este espacio se cerró o no lo tienes abierto." />;

  const entrarOSalir = async () => {
    if (!userId || ocupado) return;
    setOcupado(true); setAviso(null);
    const r = d.soy ? await leaveSpace(userId, id) : await joinSpace(userId, id);
    if (r.success) await cargar(); else setAviso({ texto: r.error ?? 'No se guardó. Inténtalo de nuevo.', error: true });
    setOcupado(false);
  };
  const publicar = async () => {
    const t = texto.trim();
    if (!userId || !t || ocupado) return;
    if (containsBannedContent(t)) { setAviso({ texto: 'Tu mensaje no respeta las normas de la comunidad. Edítalo para continuar.', error: true }); return; }
    setOcupado(true); setAviso(null);
    const { error } = await db.from('community_posts').insert({ user_id: userId, content: t, space_id: id, is_pinned: false });
    if (error) setAviso({ texto: 'No se publicó. Lo que escribiste sigue aquí.', error: true }); else { setTexto(''); await cargar(); }
    setOcupado(false);
  };
  /** Una reacción por persona; null la quita. */
  const reaccionar = async (post: string, tipo: string | null) => {
    if (!userId) return;
    const antes = d.reacciones;
    setD({ ...d, reacciones: [...antes.filter((r) => r.post_id !== post || r.user_id !== userId), ...(tipo ? [{ post_id: post, user_id: userId, type: tipo }] : [])] });
    const r = tipo ? await setPostReaction(userId, post, tipo) : await removePostReaction(userId, post);
    if (!r.success) { setD((v) => v && { ...v, reacciones: antes }); setAviso({ texto: 'No se guardó tu reacción.', error: true }); }
  };
  const reportar = async (motivo: string) => {
    const r = reporta;
    setReporta(null); setAbierta(null);
    if (!userId || !r) return;
    const res = await reportTarget(userId, r.tipo, r.id, motivo);
    setAviso(res.success ? { texto: 'Gracias. Lo revisará el equipo.' } : { texto: 'No se envió el reporte. Inténtalo de nuevo.', error: true });
  };
  const bloquear = (p: Publicacion) => showAlert('Bloquear miembro', `No verás más el contenido de ${p.autor}. ¿Continuar?`, [
    { text: 'Cancelar', style: 'cancel' },
    {
      text: 'Bloquear', style: 'destructive',
      onPress: async () => {
        const { error } = await db.from('user_blocks').insert({ blocker_id: userId, blocked_id: p.user_id });
        if (error) { setAviso({ texto: `No pudimos bloquear a ${p.autor}. Inténtalo de nuevo.`, error: true }); return; }
        setD((v) => v && { ...v, muro: v.muro.filter((y) => y.user_id !== p.user_id) });
      },
    },
  ]);
  return (
    <Pantalla
      meta="ESPACIO" metaRight={`${x.members_count} ${x.members_count === 1 ? 'MIEMBRO' : 'MIEMBROS'}`} title={x.name} sub={x.description || undefined}
      hero={d.soy ? undefined : <BotonOro label={ocupado ? 'ENTRANDO…' : 'UNIRME'} disabled={ocupado} onPress={() => { void entrarOSalir(); }} />} onRefresh={cargar}>
      {aviso && <Aviso error={aviso.error}>{aviso.texto}</Aviso>}
      {d.soy && (
        <>
          <Campo label="Comparte algo" placeholder="Con tus palabras" value={texto} onChangeText={setTexto} multiline maxLength={500} />
          {!!texto.trim() && <BotonOro label={ocupado ? 'PUBLICANDO…' : 'PUBLICAR'} disabled={ocupado} onPress={() => { void publicar(); }} />}
        </>
      )}
      {d.eventos.length > 0 && <Titulo>Lo que viene</Titulo>}
      {d.eventos.map((e) => <Renglon key={e.id} titulo={e.title} detalle={formatEventDate(e.starts_at, e.timezone)} onPress={() => router.push(`/comunidad/eventos/${e.id}` as never)} />)}

      <Titulo>El muro</Titulo>
      {d.muro.length === 0 && <Aviso>{d.soy ? 'Todavía no hay nada. Abre la conversación.' : 'Todavía no hay nada publicado.'}</Aviso>}
      {d.muro.map((p) => (
        <View key={p.id} style={s.post}>
          <View style={s.cabeza}>
            <Avatar id={p.user_id} name={p.autor} uri={p.avatar ?? undefined} size={36} />
            <Text style={s.autor}>{p.autor}</Text>
            <Text style={s.hora}>{hace(p.created_at)}</Text>
          </View>
          <Text style={s.texto}>{p.content}</Text>
          <View style={s.pie}>
            <View style={s.reacciones}>
              <EmojiReactionBar groups={groupReactions(d.reacciones.filter((r) => r.post_id === p.id), userId ?? null)} onSelect={(t) => { void reaccionar(p.id, t); }} disabled={!userId} />
            </View>
            <Pressable style={s.icono} onPress={() => setComentarios(p.id)} accessibilityRole="button" accessibilityLabel={`Comentarios: ${p.comments_count}. Abrir`}>
              <MaterialIcons name="chat-bubble-outline" size={18} color={palette.ash} />
              <Text style={s.hora}>{p.comments_count}</Text>
            </Pressable>
            <Pressable style={s.icono} onPress={() => setAbierta(abierta === p.id ? null : p.id)} accessibilityRole="button"
              accessibilityState={{ expanded: abierta === p.id }} accessibilityLabel={`Más sobre la publicación de ${p.autor}`}>
              <MaterialIcons name="more-horiz" size={20} color={palette.ash} />
            </Pressable>
          </View>
          {abierta === p.id && (
            <View style={s.mas}>
              <Discreto label="Reportar" onPress={() => setReporta({ tipo: 'post', id: p.id })} />
              {p.user_id !== userId && <Discreto peligro label={`Bloquear a ${p.autor}`} onPress={() => bloquear(p)} />}
            </View>
          )}
        </View>
      ))}
      <Pliegue label="MÁS" last>
        {d.soy && <Discreto label="Salir de este espacio" disabled={ocupado} onPress={() => { void entrarOSalir(); }} />}
        <Discreto label="Reportar este espacio" onPress={() => setReporta({ tipo: 'space', id })} />
      </Pliegue>
      <CommentSheet
        postId={comentarios} userId={userId ?? null} visible={!!comentarios} onClose={() => setComentarios(null)}
        onCountChange={(post, n) => setD((v) => v && { ...v, muro: v.muro.map((p) => (p.id === post ? { ...p, comments_count: Math.max(0, p.comments_count + n) } : p)) })}
      />
      <ReportReasonSheet
        visible={!!reporta} title={reporta?.tipo === 'space' ? '¿Por qué reportas este espacio?' : '¿Por qué reportas esta publicación?'}
        onPick={(m) => { void reportar(m); }} onClose={() => setReporta(null)}
      />
    </Pantalla>
  );
}

const s = StyleSheet.create({
  post: { borderTopWidth: 1, borderTopColor: palette.line, paddingVertical: 20, gap: 12 },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  autor: { flex: 1, fontFamily: Fonts.sans, fontWeight: '700', fontSize: 16, color: palette.ivory },
  hora: { fontFamily: Fonts.sans, fontSize: 15, color: palette.ash },
  texto: { fontFamily: Fonts.sans, fontSize: 18, lineHeight: 27, color: palette.ivory, maxWidth: 720 },
  pie: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reacciones: { flex: 1 },
  icono: { minHeight: 44, minWidth: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  mas: { flexDirection: 'row', flexWrap: 'wrap', gap: 24 },
});
