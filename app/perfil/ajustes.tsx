/**
 * Ajustes — cuenta, avisos, reloj y apariencia a la vista; lo legal y lo
 * delicado (descargar, borrar) doblado en «Mis datos y privacidad».
 */
import * as Haptics from 'expo-haptics';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, Share, StyleSheet, Switch, Text, View } from 'react-native';

import { AccessField } from '@/components/auth/AccessFrame';
import { BotonOro, Fila, Pantalla, Pliegue } from '@/components/pantalla';
import { Fonts, palette, spacing } from '@/constants/theme';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { useStaffRole } from '@/hooks/useIsAdmin';
import { useSubscription } from '@/hooks/useSubscription';
import { localDateKey } from '@/lib/utils';
import { renovarAviso } from '@/hooks/use-aviso-pregunta';
import { guardarAviso, leerAviso, type Aviso } from '@/lib/metacognicion';
import { HORAS, horaEnTexto } from '@/lib/metacognicionLogic';
import {
  cancelCheckinReminders, hayRecordatorioCheckin, permisoConcedido, requestNotificationPermissions, scheduleCheckinReminder,
} from '@/services/notifications';

const LEGALES = [
  { route: '/legal/privacidad', label: 'PRIVACIDAD', value: 'Cómo tratamos tus datos' },
  { route: '/legal/terminos', label: 'TÉRMINOS', value: 'Condiciones del servicio' },
  { route: '/legal/salud', label: 'SALUD', value: 'Bienestar, no consejo médico' },
  { route: '/legal/fuentes', label: 'FUENTES MÉDICAS', value: 'De dónde sale la información' },
];

export default function AjustesScreen() {
  const router = useRouter();
  const {
    state, protocolDay, userId,
    updateProfile,
    resetOnboarding, clearData, signOut,
    deleteAccount, exportData,
  } = useLifeFlow();
  const subscription = useSubscription();
  const { isAdmin, isMentor } = useStaffRole();

  // ML Consent toggle
  const [mlConsent, setMlConsent] = useState(state.profile.mlConsent !== false);

  const handleMlConsentToggle = async (value: boolean) => {
    setMlConsent(value);
    await updateProfile({ ...state.profile, mlConsent: value });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  // Medición de uso para el mentor: activa por defecto (parte del servicio).
  const [usage, setUsage] = useState(state.profile.usageTracking !== false);
  const handleUsageToggle = async (value: boolean) => {
    setUsage(value);
    await updateProfile({ ...state.profile, usageTracking: value });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const [deleting, setDeleting]   = useState(false);
  const [exporting, setExporting] = useState(false);
  const [name, setName] = useState(state.profile.name);
  const [role, setRole] = useState(state.profile.role);
  const [notificationsOn, setNotificationsOn] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Check if notifications are already scheduled
  useEffect(() => {
    if (Platform.OS === 'web') return;
    hayRecordatorioCheckin().then(setNotificationsOn).catch(() => {});
    Promise.all([leerAviso(), permisoConcedido()])
      .then(([a, si]) => setPregunta({ ...a, on: a.on && si })).catch(() => {});
  }, []);

  // La pregunta del día: una por noche, a la hora que la persona elija.
  const [pregunta, setPregunta] = useState<Aviso>({ on: false, hora: 20 });
  const cambiarPregunta = async (a: Aviso) => {
    if (a.on && !(await requestNotificationPermissions())) {
      Alert.alert('Permisos requeridos', 'Activa las notificaciones en Configuración para recibir la pregunta.');
      return;
    }
    setPregunta(a);
    await guardarAviso(a);
    await renovarAviso(userId);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const toggleNotifications = async (value: boolean) => {
    if (value) {
      const granted = await requestNotificationPermissions();
      if (!granted) {
        Alert.alert('Permisos requeridos', 'Activa las notificaciones en Configuración para recibir recordatorios.');
        return;
      }
      await scheduleCheckinReminder(protocolDay);
      setNotificationsOn(true);
      // El permiso es uno solo: con él también empieza la pregunta, y aquí se ve encendida.
      setPregunta(await leerAviso());
      await renovarAviso(userId);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } else {
      await cancelCheckinReminders();
      setNotificationsOn(false);
    }
  };

  // Guard anti-doble-tap: updateProfile es async → evita doble submit del perfil.
  const handleSaveProfile = async () => {
    if (savingProfile) return;
    setSavingProfile(true);
    try {
      await updateProfile({ name, role });
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSignOut = () => {
    if (Platform.OS === 'web') {
      const ok = window.confirm('¿Cerrar sesión? Puedes volver a ingresar cuando quieras.');
      if (ok) { signOut(); router.replace('/'); }
      return;
    }
    Alert.alert(
      'CERRAR SESIÓN',
      '¿Cerrar sesión? Puedes volver a ingresar cuando quieras.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Cerrar sesión', style: 'destructive', onPress: async () => { await signOut(); router.replace('/'); } },
      ],
    );
  };

  const clear = () => {
    if (Platform.OS === 'web') {
      const ok = window.confirm('Se borra tu chat con Norman y se cierra la sesión en este equipo. Tu progreso guardado vuelve al entrar. ¿Continuar?');
      if (ok) clearData();
      return;
    }
    Alert.alert(
      'LIMPIAR DATOS',
      'Se borra tu chat con Norman y se cierra la sesión en este equipo. Tu progreso guardado vuelve al entrar.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Limpiar', style: 'destructive', onPress: clearData },
      ],
    );
  };

  // GDPR: Export all personal data
  const handleExport = async () => {
    setExporting(true);
    try {
      const json = await exportData();
      if (Platform.OS === 'web') {
        const blob = new Blob([json], { type: 'application/json' });
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a');
        a.href     = url;
        a.download = `polaris-datos-${localDateKey(new Date())}.json`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        await Share.share({
          message: json,
          title:   'Mis datos de Polaris',
        });
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Error al exportar';
      Alert.alert('Error', msg);
    } finally {
      setExporting(false);
    }
  };

  // GDPR: Delete account — 2-step confirmation
  // La app no vende nada: el coaching se contrata por fuera. Borrar la cuenta
  // no termina ese contrato — se avisa, sin bloquear el borrado.
  const SUBS_AVISO = 'Borrar la cuenta no termina tu contrato de servicio con Polaris: para eso, escribe a tu asesor.';

  const handleDeleteAccount = () => {
    const runDelete = async () => {
      setDeleting(true);
      try {
        await deleteAccount();
        router.replace('/');
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error al eliminar';
        Alert.alert('Error', `No se pudo eliminar la cuenta: ${msg}`);
      } finally {
        setDeleting(false);
      }
    };

    if (Platform.OS === 'web') {
      // Alert.alert no existe en web: confirm nativo, mismo contenido.
      if (window.confirm(`¿Exportar tus datos antes de borrar la cuenta?\n\n${SUBS_AVISO}`)) {
        void handleExport();
        return;
      }
      if (window.confirm('Se eliminará tu cuenta y TODOS tus datos de Polaris de forma permanente. Esta acción NO SE PUEDE DESHACER.')) {
        void runDelete();
      }
      return;
    }

    Alert.alert(
      'ELIMINAR CUENTA',
      `¿Estás seguro? Esta acción eliminará tu cuenta y TODOS tus datos de Polaris de forma permanente e irreversible.\n\n${SUBS_AVISO}`,
      [
        { text: 'Exportar mis datos', onPress: () => { void handleExport(); } },
        { text: 'Cancelar', style: 'cancel' as const },
        {
          text: 'Continuar',
          style: 'destructive' as const,
          onPress: () => {
            Alert.alert(
              'CONFIRMACIÓN FINAL',
              `Se eliminarán: historial de check-ins, conversaciones con Norman IA, progreso de lecciones y todos los datos biométricos. Esta acción NO SE PUEDE DESHACER.\n\n${SUBS_AVISO}`,
              [
                { text: 'Cancelar', style: 'cancel' as const },
                { text: 'ELIMINAR MI CUENTA', style: 'destructive' as const, onPress: () => { void runDelete(); } },
              ],
            );
          },
        },
      ],
    );
  };


  return (
    <Pantalla
      meta="AJUSTES"
      title="Ajustes"
      footer={<Text style={styles.version}>Polaris v{Constants.expoConfig?.version ?? '1.0.0'}</Text>}>
      <Pliegue label="MI CUENTA" value={state.profile.name || 'Tu nombre'}>
        <View style={styles.campos}>
          <AccessField label="NOMBRE" value={name} onChangeText={setName} returnKeyType="next" />
          <AccessField label="QUÉ HACES" value={role} onChangeText={setRole} placeholder="Fundadora, abogado…" returnKeyType="done" />
          <BotonOro label={savingProfile ? 'GUARDANDO…' : 'GUARDAR'} onPress={handleSaveProfile} disabled={savingProfile} />
        </View>
      </Pliegue>
      {/* En la web no hay avisos locales: el interruptor no haría nada. */}
      {Platform.OS !== 'web' && (
        <View style={styles.toggleRow}>
          <View style={styles.toggleText}>
            <Text style={styles.toggleTitle}>Recordarme el check-in</Text>
            <Text style={styles.toggleMeta}>Cada día a las 7:00</Text>
          </View>
          <Switch
            value={notificationsOn}
            onValueChange={toggleNotifications}
            trackColor={{ false: palette.charcoal, true: palette.gold }}
            thumbColor={notificationsOn ? palette.ink : palette.ash}
            {...SWITCH_WEB}
            accessibilityLabel="Recordarme el check-in"
          />
        </View>
      )}
      {Platform.OS !== 'web' && (
        <>
          <View style={styles.toggleRow}>
            <View style={styles.toggleText}>
              <Text style={styles.toggleTitle}>La pregunta del día</Text>
              <Text style={styles.toggleMeta}>Una por noche, para mirar cómo piensas</Text>
            </View>
            <Switch
              value={pregunta.on}
              onValueChange={(on) => { void cambiarPregunta({ ...pregunta, on }); }}
              trackColor={{ false: palette.charcoal, true: palette.gold }}
              thumbColor={pregunta.on ? palette.ink : palette.ash}
              {...SWITCH_WEB}
              accessibilityLabel="La pregunta del día"
            />
          </View>
          {pregunta.on && (
            <Fila
              label="HORA DE LA PREGUNTA"
              value={horaEnTexto(pregunta.hora)}
              onPress={() => { void cambiarPregunta({ on: true, hora: HORAS[(HORAS.indexOf(pregunta.hora as 20) + 1) % HORAS.length]! }); }}
            />
          )}
        </>
      )}
      <Fila label="MI RELOJ" value="Conectar dispositivos" onPress={() => router.push('/perfil/wearables' as never)} />
      <Fila label="APARIENCIA" value="Claro u oscuro" onPress={() => router.push('/perfil/apariencia' as never)} />
      <Fila label="GUÍAS" value="Cómo usar la app, en video" onPress={() => router.push('/navegar' as never)} />
      <Fila
        label="MI ACCESO"
        value={subscription.tier === 'free' ? 'Canjear código' : 'Activo'}
        onPress={subscription.tier === 'free' ? () => router.push('/pricing' as never) : undefined}
      />
      {(isAdmin || isMentor) && (
        <Fila label="EQUIPO" value={isAdmin ? 'Ir al panel' : 'Ir a mis clientes'} onPress={() => router.push('/admin' as never)} />
      )}
      <Pliegue label="MIS DATOS Y PRIVACIDAD" value="Tus datos son tuyos">
        <View style={styles.toggleRow}>
          <View style={styles.toggleText}>
            <Text style={styles.toggleTitle}>Medir cómo uso la app</Text>
            <Text style={styles.toggleMeta}>Pantallas, toques y tiempo. Solo lo ven tu mentor y el equipo Polaris.</Text>
          </View>
          <Switch
            value={usage}
            onValueChange={handleUsageToggle}
            trackColor={{ false: palette.charcoal, true: palette.gold }}
            thumbColor={usage ? palette.ink : palette.ash}
            {...SWITCH_WEB}
            accessibilityLabel="Medir cómo uso la app"
          />
        </View>
        <View style={[styles.toggleRow, styles.toggleRowLast]}>
          <View style={styles.toggleText}>
            <Text style={styles.toggleTitle}>Usar mis datos para mejorar</Text>
            <Text style={styles.toggleMeta}>Personaliza lo que Polaris te recomienda. Tus datos nunca se venden.</Text>
          </View>
          <Switch
            value={mlConsent}
            onValueChange={handleMlConsentToggle}
            trackColor={{ false: palette.charcoal, true: palette.gold }}
            thumbColor={mlConsent ? palette.ink : palette.ash}
            {...SWITCH_WEB}
            accessibilityLabel="Usar mis datos para mejorar"
          />
        </View>
        <Fila
          label="MIS DATOS"
          value={exporting ? 'Preparando…' : 'Descargar todo'}
          onPress={exporting ? undefined : handleExport}
        />
        {LEGALES.map((l) => (
          <Fila key={l.route} label={l.label} value={l.value} onPress={() => router.push(l.route as never)} />
        ))}
      <View style={styles.cuentaQuiet}>
        <Pressable onPress={resetOnboarding} accessibilityRole="button" style={styles.quietLink}>
          <Text style={styles.quietText}>Repetir la bienvenida</Text>
        </Pressable>
        <Pressable onPress={clear} accessibilityRole="button" style={styles.quietLink}>
          <Text style={styles.quietText}>Borrar los datos de este dispositivo</Text>
        </Pressable>
        <Pressable
          onPress={handleDeleteAccount}
          disabled={deleting}
          accessibilityRole="button"
          accessibilityLabel="Eliminar mi cuenta y todos mis datos"
          style={styles.quietLink}>
          <Text style={styles.dangerText}>{deleting ? 'Eliminando…' : 'Eliminar mi cuenta'}</Text>
        </Pressable>
      </View>
      </Pliegue>
      <Fila label="SESIÓN" value="Cerrar sesión" onPress={handleSignOut} last />
    </Pantalla>
  );
}

// react-native-web ignora thumbColor cuando está encendido y pinta su teal
// por defecto (#009688): activeThumbColor es su prop para ese estado.
const SWITCH_WEB = { activeThumbColor: palette.ink, activeTrackColor: palette.gold } as object;

const styles = StyleSheet.create({
  campos: { gap: spacing.lg, paddingTop: spacing.sm, maxWidth: 560 },
  toggleRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, paddingVertical: 14,
    borderTopWidth: 1, borderTopColor: palette.line,
  },
  toggleRowLast: {},
  toggleText: { flex: 1, gap: 2 },
  toggleTitle: { fontFamily: Fonts.sans, fontSize: 16, color: palette.ivory },
  toggleMeta: { fontFamily: Fonts.sans, fontSize: 14, lineHeight: 20, color: palette.smoke },
  cuentaQuiet: { marginTop: spacing.md, alignItems: 'flex-start' },
  quietLink: { minHeight: 44, justifyContent: 'center' },
  quietText: { fontFamily: Fonts.sans, fontSize: 15, color: palette.smoke },
  dangerText: { fontFamily: Fonts.sans, fontSize: 15, color: palette.dangerText },
  version: { fontFamily: Fonts.sans, fontSize: 13, color: palette.smoke, textAlign: 'center' },
});
