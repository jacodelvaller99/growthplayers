/**
 * Admin — Semana: lo que les está pasando a todos los clientes, junto.
 *
 * Lee los resúmenes de sesión del periodo (memory_summaries, RLS admin) y
 * muestra qué temas fijos se repiten, quién tiene compromisos vencidos y
 * quién no ha tenido sesión. Con eso genera el brief de la clase de
 * mentalidad del lunes: patrones, nunca casos.
 */
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GoldDivider, PremiumCard, useScreen } from '@/components/polaris';
import { Fonts, palette, radii, spacing, typography } from '@/constants/theme';
import { fetchPeriodSummaries, fetchSaleCalls, fetchUsers, type PeriodSummary } from '@/lib/admin/queries';
import type { AdminUser } from '@/lib/admin/types';
import { BRIEF_MIN_CLIENTS, buildClassBriefPrompt, buildObjectionsPrompt, clientBoard, isInternalAccount, topicTrend } from '@/lib/memoryLogic';
import { makeMinimalContext } from '@/lib/memorySummarizer';
import { streamMentorResponse } from '@/lib/mentor';
import { fetchExecutionDashboard, type ExecutionDashboardRow } from '@/lib/mentorExecution';

const DAY = 86_400_000;
const PERIODS = [{ days: 7, label: 'SEMANA' }, { days: 30, label: 'MES' }, { days: 365, label: 'AÑO' }] as const;
const SESSION_SOURCES = ['plaud', 'mentorship'];

export default function AdminSemanaScreen() {
  const sc = useScreen();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [days, setDays] = useState<number>(7);
  const [rows, setRows] = useState<PeriodSummary[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [exec, setExec] = useState<ExecutionDashboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [brief, setBrief] = useState('');
  const [briefBusy, setBriefBusy] = useState(false);
  const [briefError, setBriefError] = useState('');
  const [sales, setSales] = useState<{ summary: string }[]>([]);
  const [objections, setObjections] = useState('');
  const [objBusy, setObjBusy] = useState(false);
  const [objError, setObjError] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    // Doble ventana: el periodo y el anterior, para ver si un tema sube o baja.
    const [sums, us, ex, sl] = await Promise.all([
      fetchPeriodSummaries(days * 2), fetchUsers(), fetchExecutionDashboard(), fetchSaleCalls(days),
    ]);
    // Fuera el equipo y las cuentas de prueba: el tablero es de clientes.
    const internal = new Set(us.filter(isInternalAccount).map((u) => u.id));
    const known = new Set(us.map((u) => u.id));
    const isClient = (id: string) => id.startsWith('plaud:') || (known.has(id) && !internal.has(id));
    setRows(sums.filter((r) => isClient(r.user_id)));
    setSales(sl);
    setObjections('');
    setObjError('');
    setUsers(us.filter((u) => !internal.has(u.id)));
    setExec(ex.filter((e) => isClient(e.user_id)));
    setBrief('');
    setBriefError('');
    setLoading(false);
  }, [days]);
  useEffect(() => { load(); }, [load]);

  const cut = Date.now() - days * DAY;
  const current = rows.filter((r) => new Date(r.created_at).getTime() >= cut);
  const previous = rows.filter((r) => new Date(r.created_at).getTime() < cut);
  const trend = topicTrend(current, previous);
  const clientsInPeriod = new Set(current.map((r) => r.user_id)).size;

  const withSession = new Set(current.filter((r) => SESSION_SOURCES.includes(r.source_type)).map((r) => r.user_id));
  const noSession = users.filter((u) =>
    !!u.subscription_tier && u.subscription_tier !== 'free' && !withSession.has(u.id));
  const board = clientBoard(
    current,
    Object.fromEntries(users.map((u) => [u.id, u.name])),
    Object.fromEntries(exec.map((e) => [e.user_id, e.overdue])),
  );

  const readObjections = async () => {
    if (objBusy || sales.length === 0) return;
    setObjBusy(true); setObjections(''); setObjError('');
    try {
      let out = '';
      await streamMentorResponse(makeMinimalContext('Norman'), buildObjectionsPrompt(sales), [], (d) => { out += d; setObjections(out); }, undefined, false);
      if (!out.trim()) setObjError('La IA no respondió. Inténtalo de nuevo.');
    } catch {
      setObjError('No se pudieron leer las llamadas. Inténtalo de nuevo.');
    }
    setObjBusy(false);
  };

  const canBrief = clientsInPeriod >= BRIEF_MIN_CLIENTS;
  const go = (id: string) => router.push(`/admin/usuarios/${id}` as never);

  const generateBrief = async () => {
    if (!canBrief || briefBusy) return;
    setBriefBusy(true); setBrief(''); setBriefError('');
    try {
      const prompt = buildClassBriefPrompt(
        current,
        [...users.map((u) => u.name), ...current.filter((r) => r.user_id.startsWith('plaud:')).map((r) => r.user_id.slice(6))],
        trend,
      );
      let out = '';
      await streamMentorResponse(makeMinimalContext('Norman'), prompt, [], (d) => { out += d; setBrief(out); }, undefined, false);
      if (!out.trim()) setBriefError('La IA no respondió. Inténtalo de nuevo.');
    } catch {
      setBriefError('No se pudo generar el brief. Inténtalo de nuevo.');
    }
    setBriefBusy(false);
  };

  return (
    <ScrollView
      style={sc.root}
      contentContainerStyle={[sc.content, { paddingTop: insets.top + 16, paddingBottom: 80 }]}
      showsVerticalScrollIndicator={false}>
      <View style={s.topRow}>
        <Pressable onPress={() => router.back()} style={s.backBtn} accessibilityRole="button" accessibilityLabel="Volver" hitSlop={8}>
          <MaterialIcons name="arrow-back" size={22} color={palette.ash} />
        </Pressable>
        <Text style={s.title}>SEMANA</Text>
        <View style={{ width: 44 }} />
      </View>

      <View style={s.chips}>
        {PERIODS.map((p) => (
          <Pressable
            key={p.days}
            onPress={() => setDays(p.days)}
            style={[s.chip, days === p.days && s.chipOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: days === p.days }}
            accessibilityLabel={`Ver ${p.label.toLowerCase()}`}>
            <Text style={[s.chipText, days === p.days && s.chipTextOn]}>{p.label}</Text>
          </Pressable>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color={palette.goldText} style={{ marginTop: spacing.xxxl }} />
      ) : (
        <>
          <Text style={s.intro}>
            {current.length} {current.length === 1 ? 'resumen' : 'resúmenes'} de {clientsInPeriod}{' '}
            {clientsInPeriod === 1 ? 'cliente' : 'clientes'} en los últimos {days} días.
          </Text>

          <GoldDivider label="DE QUÉ SE ESTÁ HABLANDO" />
          <PremiumCard style={s.card}>
            {trend.length === 0 ? (
              <Text style={s.empty}>Aún no hay sesiones con temas en este periodo. Cárgalas en Sesiones.</Text>
            ) : trend.map((t) => (
              <View key={t.topic} style={s.row}>
                <Text style={s.rowName}>{t.topic}</Text>
                <Text style={s.rowSub}>
                  {t.prev === 0 ? 'nuevo' : t.count > t.prev ? `sube (antes ${t.prev})` : t.count < t.prev ? `baja (antes ${t.prev})` : 'igual'}
                </Text>
                <Text style={s.rowMetric}>{t.count}</Text>
              </View>
            ))}
          </PremiumCard>

          <GoldDivider label={`CÓMO ESTÁ CADA CLIENTE (${board.length})`} />
          <PremiumCard style={s.card}>
            {board.length === 0 ? <Text style={s.empty}>Nadie tuvo actividad en este periodo.</Text> : board.map((c) => (
              <View key={c.id}>
                <Pressable
                  onPress={() => setOpen(open === c.id ? null : c.id)}
                  style={s.row}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open === c.id }}
                  accessibilityLabel={`${c.name}. ${c.topics.join(', ') || 'sin temas'}${c.overdue ? `. ${c.overdue} tareas vencidas` : ''}`}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.rowName}>{c.name}</Text>
                    <Text style={s.rowSub}>{c.topics.join(' · ') || 'Sin sesión en el periodo'}</Text>
                  </View>
                  {c.overdue > 0 && <Text style={s.rowWarn}>{c.overdue} vencidas</Text>}
                  <MaterialIcons name={open === c.id ? 'expand-less' : 'expand-more'} size={20} color={palette.smoke} />
                </Pressable>
                {open === c.id && (
                  <View style={s.detail}>
                    <Text style={s.rowSub}>
                      {c.count} {c.count === 1 ? 'resumen' : 'resúmenes'}{c.lastAt ? ` · último ${c.lastAt.slice(0, 10)}` : ''}
                    </Text>
                    {!!c.snippet && <Text style={s.snippet}>{c.snippet}…</Text>}
                    {c.id.startsWith('plaud:')
                      ? <Text style={s.rowSub}>Sin cuenta en la app: solo hay lo grabado en Plaud.</Text>
                      : (
                        <Pressable onPress={() => go(c.id)} style={s.link} accessibilityRole="button" accessibilityLabel={`Abrir el expediente de ${c.name}`}>
                          <Text style={s.linkText}>ABRIR EXPEDIENTE</Text>
                        </Pressable>
                      )}
                  </View>
                )}
              </View>
            ))}
          </PremiumCard>

          <GoldDivider label="CLASE DEL LUNES" />
          <PremiumCard style={s.card}>
            {!canBrief && (
              <Text style={s.empty}>
                Hacen falta sesiones de al menos {BRIEF_MIN_CLIENTS} clientes en el periodo. Con menos, cualquiera se reconocería en la clase.
              </Text>
            )}
            <Pressable
              style={[s.btn, (!canBrief || briefBusy) && { opacity: 0.4 }]}
              onPress={generateBrief}
              disabled={!canBrief || briefBusy}
              accessibilityRole="button"
              accessibilityState={{ disabled: !canBrief || briefBusy }}
              accessibilityLabel="Generar el brief de la clase del lunes">
              {briefBusy && !brief
                ? <ActivityIndicator size="small" color={palette.ink} />
                : <Text style={s.btnText}>{brief ? 'GENERAR DE NUEVO' : 'GENERAR BRIEF'}</Text>}
            </Pressable>
            {!!briefError && <Text style={s.error}>{briefError}</Text>}
            {!!brief && <Text style={s.brief} selectable>{brief}</Text>}
          </PremiumCard>

          <GoldDivider label={`OBJECIONES EN VENTAS (${sales.length} llamadas)`} />
          <PremiumCard style={s.card}>
            {sales.length === 0 && <Text style={s.empty}>No hay llamadas de venta en este periodo. Prueba con AÑO.</Text>}
            <Pressable
              style={[s.btn, (sales.length === 0 || objBusy) && { opacity: 0.4 }]}
              onPress={readObjections}
              disabled={sales.length === 0 || objBusy}
              accessibilityRole="button"
              accessibilityState={{ disabled: sales.length === 0 || objBusy }}
              accessibilityLabel="Leer las objeciones de las llamadas de venta">
              {objBusy && !objections
                ? <ActivityIndicator size="small" color={palette.ink} />
                : <Text style={s.btnText}>{objections ? 'LEER DE NUEVO' : 'LEER OBJECIONES'}</Text>}
            </Pressable>
            {!!objError && <Text style={s.error}>{objError}</Text>}
            {!!objections && <Text style={s.brief} selectable>{objections}</Text>}
          </PremiumCard>

          <GoldDivider label={`SIN SESIÓN EN ${days} DÍAS (${noSession.length})`} />
          <PremiumCard style={s.card}>
            {noSession.length === 0 ? <Text style={s.empty}>Todos tuvieron sesión.</Text> : noSession.map((u) => (
              <Pressable key={u.id} onPress={() => go(u.id)} style={s.row} accessibilityRole="button" accessibilityLabel={`${u.name}, sin sesión. Ver cliente`}>
                <Text style={s.rowName}>{u.name}</Text>
                <MaterialIcons name="chevron-right" size={20} color={palette.smoke} />
              </Pressable>
            ))}
          </PremiumCard>
        </>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: Fonts.display, fontSize: 18, fontWeight: '800', color: palette.ivory, letterSpacing: 2 },
  chips: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  chip: {
    paddingHorizontal: spacing.lg, minHeight: 44, borderRadius: 999, justifyContent: 'center',
    borderWidth: 1, borderColor: palette.lineGold, backgroundColor: palette.goldGlow,
  },
  chipOn: { backgroundColor: palette.gold, borderColor: palette.gold },
  chipText: { fontFamily: Fonts.display, fontSize: 11, fontWeight: '800', letterSpacing: 1, color: palette.goldText },
  chipTextOn: { color: palette.ink },
  intro: { ...typography.body, color: palette.ash, marginBottom: spacing.sm },
  card: { gap: spacing.sm, marginBottom: spacing.md },
  empty: { ...typography.caption, color: palette.smoke, fontSize: 12 },
  error: { ...typography.caption, color: palette.danger, fontSize: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  rowName: { ...typography.section, color: palette.ivory, fontSize: 13, flex: 1 },
  rowSub: { ...typography.caption, color: palette.smoke, fontSize: 11 },
  rowWarn: { ...typography.caption, color: palette.danger, fontSize: 12 },
  detail: { gap: spacing.sm, paddingBottom: spacing.md },
  snippet: { ...typography.body, color: palette.ash, fontSize: 13, lineHeight: 20 },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { fontFamily: Fonts.display, fontSize: 11, fontWeight: '800', letterSpacing: 1, color: palette.goldText },
  rowMetric: { ...typography.label, color: palette.goldText, fontSize: 14, minWidth: 24, textAlign: 'right', fontVariant: ['tabular-nums'] },
  btn: {
    alignItems: 'center', justifyContent: 'center', backgroundColor: palette.gold,
    borderRadius: radii.sm, minHeight: 48,
  },
  btnText: { fontFamily: Fonts.display, fontSize: 13, fontWeight: '800', color: palette.ink, letterSpacing: 1 },
  brief: { ...typography.body, color: palette.ivory, fontSize: 14, lineHeight: 22 },
});
