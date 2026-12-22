/**
 * Admin — Plaud: cola de revisión + sincronización de mentorías grabadas.
 *
 * Toda grabación con cliente conocido queda como ficha por aprobar
 * (admin/grabacion/[id]). Aquí: sincronizar Plaud a demanda, decir de quién es
 * lo que no se reconoció y ver el historial.
 */

import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GoldDivider, PremiumCard, useScreen } from '@/components/polaris';
import { Fonts, palette, radii, spacing, typography } from '@/constants/theme';
import { showAlert } from '@/lib/confirm';
import { localDateKey } from '@/lib/utils';
import { fetchUsers } from '@/lib/admin/queries';
import type { AdminUser } from '@/lib/admin/types';
import type { ParsedSummary } from '@/lib/memoryLogic';
import { makeMinimalContext, summarizeConversation, updateProfileFromSummary } from '@/lib/memorySummarizer';
import { suggestTasksFromCommitments } from '@/lib/mentorExecution';
import {
  assignPlaudImport,
  fetchPlaudImports,
  ignorePlaudImport,
  triggerPlaudSync,
  type PlaudImportRow,
} from '@/lib/plaud';

const STATUS_LABEL: Record<PlaudImportRow['status'], string> = {
  pending_review: 'EN COLA',
  processing: 'PROCESANDO',
  ready: 'POR APROBAR',
  imported: 'APROBADA',
  ignored: 'IGNORADO',
  error: 'ERROR',
};

const STATUS_COLOR: Record<PlaudImportRow['status'], string> = {
  pending_review: palette.goldText,
  processing: palette.smoke,
  ready: palette.goldText,
  imported: palette.success,
  ignored: palette.smoke,
  error: palette.danger,
};

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('es-CO', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

function formatDuration(sec: number | null): string {
  if (!sec) return '';
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}min` : `${m} min`;
}

// ─── Fila de la cola de revisión (con selector de cliente) ────────────────────
function QueueRow({
  imp, users, onAssign, onIgnore, busy,
}: {
  imp: PlaudImportRow;
  users: AdminUser[];
  onAssign: (userId: string) => void;
  onIgnore: () => void;
  busy: boolean;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);

  return (
    <PremiumCard style={qr.card}>
      <View style={qr.header}>
        <MaterialIcons name="mic" size={18} color={palette.goldText} />
        <View style={{ flex: 1 }}>
          <Text style={qr.name}>{imp.recording_name ?? '(sin nombre)'}</Text>
          <Text style={qr.meta}>
            {formatDate(imp.recorded_at ?? imp.created_at)}
            {imp.duration_sec ? ` · ${formatDuration(imp.duration_sec)}` : ''}
          </Text>
        </View>
      </View>

      {imp.plaud_summary ? (
        <Text style={qr.summary} numberOfLines={3}>{imp.plaud_summary}</Text>
      ) : null}

      {busy ? (
        <ActivityIndicator size="small" color={palette.goldText} />
      ) : pickerOpen ? (
        <View style={qr.picker}>
          <Text style={qr.pickerTitle}>¿DE QUIÉN ES ESTA SESIÓN?</Text>
          <View style={qr.pickerGrid}>
            {users.map((u) => (
              <Pressable
                key={u.id}
                style={qr.userChip}
                onPress={() => onAssign(u.id)}
                accessibilityRole="button"
                accessibilityLabel={`Asignar a ${u.name}`}>
                <Text style={qr.userChipText}>{u.name}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={() => setPickerOpen(false)} style={qr.cancelBtn} accessibilityRole="button" accessibilityLabel="Cancelar asignación">
            <Text style={qr.cancelText}>Cancelar</Text>
          </Pressable>
        </View>
      ) : (
        <View style={qr.actions}>
          <Pressable
            style={qr.assignBtn}
            onPress={() => setPickerOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Asignar a un cliente">
            <MaterialIcons name="person-add" size={15} color={palette.ink} />
            <Text style={qr.assignText}>ASIGNAR CLIENTE</Text>
          </Pressable>
          <Pressable style={qr.ignoreBtn} onPress={onIgnore} accessibilityRole="button" accessibilityLabel="Ignorar esta grabación">
            <Text style={qr.ignoreText}>Ignorar</Text>
          </Pressable>
        </View>
      )}
    </PremiumCard>
  );
}

const qr = StyleSheet.create({
  card: { gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  name: { ...typography.section, color: palette.ivory, fontSize: 14 },
  meta: { ...typography.mono, color: palette.smoke, fontSize: 10, marginTop: 2 },
  summary: { ...typography.caption, color: palette.ash, fontSize: 12, lineHeight: 17 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  assignBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, backgroundColor: palette.gold, borderRadius: radii.sm,
    paddingVertical: spacing.md, minHeight: 44,
  },
  assignText: { fontFamily: Fonts.display, color: palette.ink, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  ignoreBtn: { paddingHorizontal: spacing.md, minHeight: 44, justifyContent: 'center' },
  ignoreText: { ...typography.caption, color: palette.smoke },
  picker: { gap: spacing.sm },
  pickerTitle: { ...typography.label, color: palette.goldText, fontSize: 10, letterSpacing: 1.2 },
  pickerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  userChip: {
    paddingHorizontal: spacing.md, paddingVertical: 10, minHeight: 44,
    borderRadius: radii.sm, borderWidth: 1, borderColor: palette.lineGold,
    backgroundColor: palette.goldGlow, justifyContent: 'center',
  },
  userChipText: { fontFamily: Fonts.display, color: palette.goldText, fontSize: 12 },
  cancelBtn: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  cancelText: { ...typography.caption, color: palette.smoke },
});

// ─── Cargar una sesión a mano (cliente + fecha real + texto) ───────────────────
// ponytail: una sesión por vez y sin edición previa al guardado; el formulario
// queda abierto con el mismo cliente para cargar la siguiente. Lote real cuando
// plaud-sync tenga credencial.
const todayIso = () => localDateKey(new Date());

function ManualLoad({ users, onCreateClient }: { users: AdminUser[]; onCreateClient: () => void }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [date, setDate] = useState(todayIso());
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ name: string; date: string; parsed: ParsedSummary } | null>(null);

  const user = users.find((u) => u.id === userId);
  const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) && date <= todayIso();
  const ready = !!user && dateOk && text.trim().length > 0 && !busy;

  const process = async () => {
    if (!ready || !user) return;
    setBusy(true); setError(''); setResult(null);
    const ctx = makeMinimalContext(user.name);
    const parsed = await summarizeConversation(
      user.id, ctx, [{ role: 'user', text: text.trim() }], 'plaud', undefined, `${date}T12:00:00Z`,
    );
    if (!parsed) {
      setError('No se pudo guardar la sesión. El texto sigue aquí: inténtalo de nuevo.');
    } else {
      await updateProfileFromSummary(user.id, ctx, parsed);
      await suggestTasksFromCommitments(user.id, parsed.commitments);
      setResult({ name: user.name, date, parsed });
      setText('');
    }
    setBusy(false);
  };

  return (
    <PremiumCard style={ml.card}>
      <Text style={ml.title}>CARGAR UNA SESIÓN</Text>

      <Text style={ml.label}>CLIENTE</Text>
      <View style={qr.pickerGrid}>
        {users.map((u) => (
          <Pressable
            key={u.id}
            style={[qr.userChip, u.id === userId && ml.chipOn]}
            onPress={() => setUserId(u.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: u.id === userId }}
            accessibilityLabel={`Sesión de ${u.name}`}>
            <Text style={[qr.userChipText, u.id === userId && ml.chipOnText]}>{u.name}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable onPress={onCreateClient} style={ml.link} accessibilityRole="button" accessibilityLabel="Crear un cliente nuevo">
        <Text style={ml.linkText}>¿No está en la lista? Crear cliente</Text>
      </Pressable>

      <Text style={ml.label}>FECHA DE LA SESIÓN</Text>
      <TextInput
        value={date}
        onChangeText={setDate}
        placeholder="AAAA-MM-DD"
        placeholderTextColor={palette.smoke}
        style={ml.dateInput}
        accessibilityLabel="Fecha de la sesión, año mes día"
      />
      {!dateOk && <Text style={styles.errorText}>Usa el formato AAAA-MM-DD y una fecha que ya pasó.</Text>}

      <Text style={ml.label}>TRANSCRIPCIÓN O RESUMEN</Text>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Pega aquí lo que dio Plaud, Zoom o tus notas…"
        placeholderTextColor={palette.smoke}
        style={ml.textInput}
        multiline
        textAlignVertical="top"
        accessibilityLabel="Transcripción o resumen de la sesión"
      />

      {!!error && <Text style={styles.errorText}>{error}</Text>}

      <Pressable
        style={[styles.syncBtn, { marginTop: 0 }, !ready && { opacity: 0.4 }]}
        onPress={process}
        disabled={!ready}
        accessibilityRole="button"
        accessibilityState={{ disabled: !ready }}
        accessibilityLabel="Cargar sesión">
        {busy
          ? <ActivityIndicator size="small" color={palette.ink} />
          : <Text style={styles.syncText}>CARGAR SESIÓN</Text>}
      </Pressable>

      {result && (
        <View style={ml.result}>
          <Text style={ml.resultHead}>GUARDADA · {result.name} · {result.date}</Text>
          {!!result.parsed.summary && <Text style={qr.summary}>{result.parsed.summary}</Text>}
          {result.parsed.key_topics.length > 0 && (
            <Text style={ml.resultLine}>Temas: {result.parsed.key_topics.slice(0, 3).join(' · ')}</Text>
          )}
          {!!result.parsed.emotional_tone && <Text style={ml.resultLine}>Cómo llegó: {result.parsed.emotional_tone}</Text>}
          {result.parsed.commitments.length > 0 && (
            <View style={{ gap: 4 }}>
              <Text style={ml.resultLine}>Tareas propuestas para aprobar ({result.parsed.commitments.length}):</Text>
              {result.parsed.commitments.map((c, i) => (
                <Text key={i} style={qr.summary}>— {c}</Text>
              ))}
            </View>
          )}
        </View>
      )}
    </PremiumCard>
  );
}

const ml = StyleSheet.create({
  card: { gap: spacing.sm, marginBottom: spacing.md },
  title: { ...typography.section, color: palette.ivory, fontSize: 13 },
  label: { ...typography.label, color: palette.goldText, fontSize: 11, letterSpacing: 1.2, marginTop: spacing.sm },
  chipOn: { backgroundColor: palette.gold, borderColor: palette.gold },
  chipOnText: { color: palette.ink },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { ...typography.caption, color: palette.goldText, fontSize: 12 },
  dateInput: {
    ...typography.body, color: palette.ivory, fontSize: 14, backgroundColor: palette.charcoal,
    borderRadius: radii.sm, paddingHorizontal: spacing.md, minHeight: 44, maxWidth: 180,
  },
  textInput: {
    ...typography.body, color: palette.ivory, fontSize: 13, backgroundColor: palette.charcoal,
    borderRadius: radii.sm, padding: spacing.md, minHeight: 140,
  },
  result: { gap: spacing.sm, borderTopWidth: 1, borderTopColor: palette.lineGold, paddingTop: spacing.md, marginTop: spacing.sm },
  resultHead: { ...typography.label, color: palette.success, fontSize: 11, letterSpacing: 1 },
  resultLine: { ...typography.caption, color: palette.ivory, fontSize: 12 },
});

// ─── Pantalla ─────────────────────────────────────────────────────────────────
export default function AdminPlaudScreen() {
  const sc = useScreen();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [imports, setImports] = useState<PlaudImportRow[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [imps, us] = await Promise.all([fetchPlaudImports(), fetchUsers()]);
    setImports(imps);
    setUsers(us);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleSync = async () => {
    setSyncing(true);
    const res = await triggerPlaudSync();
    setSyncing(false);
    if (res.ok) {
      showAlert(
        'Sincronización completa',
        `${res.fetched ?? 0} grabaciones revisadas · ${res.ready ?? 0} por aprobar · ${res.queued ?? 0} en cola`,
      );
    } else {
      showAlert('Error', res.error ?? 'No se pudo sincronizar');
    }
    await load();
  };

  const handleAssign = async (imp: PlaudImportRow, userId: string) => {
    setBusyId(imp.id);
    const res = await assignPlaudImport(imp.id, userId);
    setBusyId(null);
    if (res.ok) { router.push(`/admin/grabacion/${imp.id}` as never); return; }
    showAlert('Error', res.error ?? 'No se pudo asignar');
    await load();
  };

  const handleIgnore = async (imp: PlaudImportRow) => {
    setBusyId(imp.id);
    await ignorePlaudImport(imp.id);
    setBusyId(null);
    await load();
  };

  const queue = imports.filter((i) => i.status === 'pending_review' || i.status === 'error');
  const history = imports.filter((i) => i.status !== 'pending_review' && i.status !== 'error');

  return (
    <ScrollView
      style={sc.root}
      contentContainerStyle={[sc.content, { paddingTop: insets.top + 16, paddingBottom: 80 }]}
      showsVerticalScrollIndicator={false}>
      {/* Top nav */}
      <View style={styles.topRow}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Volver">
          <MaterialIcons name="arrow-back" size={22} color={palette.ash} />
        </Pressable>
        <Text style={styles.title}>SESIONES</Text>
        <View style={{ width: 40 }} />
      </View>

      <ManualLoad users={users} onCreateClient={() => router.push('/admin/usuarios' as never)} />

      {/* Cómo funciona + sincronizar */}
      <PremiumCard style={styles.infoCard}>
        <MaterialIcons name="graphic-eq" size={26} color={palette.goldText} />
        <View style={{ flex: 1 }}>
          <Text style={styles.infoTitle}>MENTORÍAS GRABADAS</Text>
          <Text style={styles.infoSub}>
            Las sesiones de Google Meet llegan solas. Las de Plaud, con el nombre del cliente
            (&ldquo;Juan Pérez, sesión 3&rdquo;). Nada llega al cliente hasta que lo apruebes.
          </Text>
        </View>
      </PremiumCard>

      <Pressable
        style={[styles.syncBtn, syncing && { opacity: 0.6 }]}
        onPress={handleSync}
        disabled={syncing}
        accessibilityRole="button"
        accessibilityState={{ disabled: syncing }}
        accessibilityLabel="Sincronizar Plaud ahora">
        {syncing
          ? <ActivityIndicator size="small" color={palette.ink} />
          : <>
              <MaterialIcons name="sync" size={18} color={palette.ink} />
              <Text style={styles.syncText}>SINCRONIZAR AHORA</Text>
            </>
        }
      </Pressable>

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={palette.goldText} />
        </View>
      ) : (
        <>
          <GoldDivider label={`COLA DE REVISIÓN (${queue.length})`} />
          {queue.length === 0 ? (
            <Text style={styles.emptyText}>
              Nada pendiente — todo lo nuevo matcheó solo o ya fue asignado.
            </Text>
          ) : (
            queue.map((imp) => (
              <View key={imp.id} style={{ gap: spacing.xs }}>
                {imp.status === 'error' && imp.error ? (
                  <Text style={styles.errorText}>Último intento falló: {imp.error}</Text>
                ) : null}
                <QueueRow
                  imp={imp}
                  users={users}
                  busy={busyId === imp.id}
                  onAssign={(userId) => handleAssign(imp, userId)}
                  onIgnore={() => handleIgnore(imp)}
                />
              </View>
            ))
          )}

          <GoldDivider label="HISTORIAL" />
          {history.length === 0 ? (
            <Text style={styles.emptyText}>Aún no hay imports. Pulsa &ldquo;Sincronizar ahora&rdquo;.</Text>
          ) : (
            history.map((imp) => (
              <Pressable
                key={imp.id}
                style={styles.historyRow}
                disabled={imp.status !== 'ready'}
                onPress={() => router.push(`/admin/grabacion/${imp.id}` as never)}
                accessibilityRole="button"
                accessibilityLabel={`Revisar ${imp.recording_name ?? 'grabación sin nombre'}`}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.historyName} numberOfLines={1}>
                    {imp.recording_name ?? '(sin nombre)'}
                  </Text>
                  <Text style={styles.historyMeta}>{formatDate(imp.recorded_at ?? imp.created_at)}</Text>
                </View>
                <Text style={[styles.historyStatus, { color: STATUS_COLOR[imp.status] }]}>
                  {STATUS_LABEL[imp.status]}
                </Text>
              </Pressable>
            ))
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: Fonts.display, fontSize: 18, fontWeight: '800', color: palette.ivory, letterSpacing: 2 },

  infoCard: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  infoTitle: { ...typography.section, color: palette.ivory, fontSize: 13, marginBottom: 6 },
  infoSub: { ...typography.body, color: palette.smoke, fontSize: 13, lineHeight: 20 },

  syncBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.sm, backgroundColor: palette.gold, borderRadius: radii.sm,
    paddingVertical: 14, minHeight: 48, marginTop: spacing.md,
  },
  syncText: { fontFamily: Fonts.display, fontSize: 13, fontWeight: '800', color: palette.ink, letterSpacing: 1 },

  loadingWrap: { alignItems: 'center', paddingVertical: spacing.xl * 2 },
  emptyText: { ...typography.caption, color: palette.smoke, fontSize: 12, lineHeight: 17 },
  errorText: { ...typography.mono, color: palette.danger, fontSize: 10 },

  historyRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: palette.graphite,
  },
  historyName: { ...typography.body, color: palette.ash, fontSize: 13 },
  historyMeta: { ...typography.mono, color: palette.smoke, fontSize: 10, marginTop: 2 },
  historyStatus: { ...typography.label, fontSize: 9, letterSpacing: 1 },
});
