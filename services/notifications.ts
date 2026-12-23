// ─── Notifications Service ────────────────────────────────────────────────────
// Recordatorio diario a las 7:00 AM — mensaje rotativo según día del protocolo.

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { preguntaDe } from '@/lib/metacognicionLogic';
import { localDateKey } from '@/lib/utils';

// ─── Mensajes rotativos ──────────────────────────────────────────────────────
const DAILY_MESSAGES = [
  '¿Cómo amaneciste, de verdad?',
  'Antes de hablar con el mundo, habla contigo.',
  'Un minuto para mirar cómo llegas al día.',
  '¿Desde qué estado vas a decidir hoy?',
  'Tu energía de ayer ya pasó. ¿Cómo está la de hoy?',
  'Primero mírate. Después el teléfono.',
  'Energía, claridad, saturación y sueño. ¿Cómo están hoy?',
];

/** Etiqueta del recordatorio diario de check-in, para poder cancelarlo sin
 *  arrastrar los recordatorios de hábitos que agenda otra parte de la app. */
const CHECKIN_REMINDER_KIND = 'checkin-daily';

// ─── Config del handler ───────────────────────────────────────────────────────
export function configureNotificationHandler(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

// ─── Pedir permisos ───────────────────────────────────────────────────────────
export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const { status: existing } = await Notifications.getPermissionsAsync();
    if (existing === 'granted') return true;
    // Android 13+: sin un canal creado antes, el sistema ni siquiera pregunta.
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Recordatorios', importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    const { status } = await Notifications.requestPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
  }
}

/** ¿Ya dio permiso? Solo mira; nunca abre la ventana del sistema. */
export async function permisoConcedido(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try { return (await Notifications.getPermissionsAsync()).status === 'granted'; } catch { return false; }
}

// ─── La pregunta del día ─────────────────────────────────────────────────────
// Un aviso por noche con la MISMA pregunta que muestra /bienestar/pensar (por eso
// lleva su día en la ruta). El día va también en el identificador: volver a
// programar reemplaza, no duplica.
const PREGUNTA_ID = 'pregunta-';
const DIAS_PREGUNTA = 14;

export async function programarPreguntas(hora: number, respondido: string | null): Promise<void> {
  if (Platform.OS === 'web') return;
  const ahora = new Date();
  for (let i = 0; i < DIAS_PREGUNTA; i += 1) {
    const cuando = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + i, hora);
    const dia = localDateKey(cuando);
    if (cuando <= ahora || dia === respondido) {
      // Puede quedar uno agendado a la hora anterior: también se quita.
      await Notifications.cancelScheduledNotificationAsync(PREGUNTA_ID + dia);
      continue;
    }
    await Notifications.scheduleNotificationAsync({
      identifier: PREGUNTA_ID + dia,
      content: { title: 'Una pregunta para hoy', body: preguntaDe(dia), sound: true, data: { route: `/bienestar/pensar?dia=${dia}` } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: cuando },
    });
  }
}

export async function cancelarPreguntas(): Promise<void> {
  if (Platform.OS === 'web') return;
  for (const n of await Notifications.getAllScheduledNotificationsAsync()) {
    if (n.identifier.startsWith(PREGUNTA_ID)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
  }
}

/** ¿Está agendado el check-in de la mañana? (Los hábitos y la pregunta no cuentan.) */
export async function hayRecordatorioCheckin(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  return (await Notifications.getAllScheduledNotificationsAsync())
    .some((n) => (n.content?.data as { kind?: string } | undefined)?.kind === CHECKIN_REMINDER_KIND);
}

// ─── Programar recordatorio diario ───────────────────────────────────────────
// protocolDay — día del protocolo (1–90) para elegir el mensaje rotativo.
export async function scheduleCheckinReminder(protocolDay = 1): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    // ANTES: `cancelAllScheduledNotificationsAsync()`. Borraba TODO lo agendado,
    // incluidos los recordatorios de hábitos de `scheduleDailyRoutineReminder`
    // (app/bienestar/habitos.tsx:188). El usuario configuraba sus rutinas de
    // mañana y noche, activaba el recordatorio de check-in en Progreso, y sus
    // hábitos desaparecían en silencio — `getScheduledRemindersByHabit` (:181)
    // lee el SO como fuente de verdad, así que al recargar los toggles salían
    // apagados sin explicación.
    //
    // Ahora se cancela SOLO este recordatorio, identificándolo por su propio
    // `data.kind` — el mismo patrón de etiquetar-y-filtrar que ya usa el mapa
    // por `habitId`.
    await cancelCheckinReminders();

    const msgIndex = (protocolDay - 1) % DAILY_MESSAGES.length;
    const body = DAILY_MESSAGES[msgIndex];

    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Tu día',
        body,
        sound: true,
        // Sin `data` el listener de app/_layout.tsx no encontraba ni `route` ni
        // `screen` y caía SIEMPRE a su fallback. Acertaba de casualidad porque
        // el fallback es /checkin, que es justo el destino de este recordatorio
        // — pero el canal era incapaz de apuntar a ningún otro sitio.
        //
        // El cuerpo se queda genérico A PROPÓSITO: esto es un DAILY que se
        // agenda una vez y se repite, así que cualquier dato de hoy ("Tensión
        // 8/10") quedaría congelado y mintiendo mañana. La notificación
        // personalizada con el porqué del día es la del servidor
        // (supabase/functions/smart-notifications), que sí recalcula en cada
        // corrida.
        data: { route: '/checkin', kind: CHECKIN_REMINDER_KIND },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: 7,
        minute: 0,
      },
    });

    return id;
  } catch (err) {
    console.warn('[Notifications] scheduleCheckinReminder error:', err);
    return null;
  }
}

/** Cancela solo los recordatorios de check-in, dejando intactos los de hábitos. */
export async function cancelCheckinReminders(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const n of scheduled) {
      const kind = (n.content?.data as { kind?: string } | undefined)?.kind;
      if (kind === CHECKIN_REMINDER_KIND) {
        await Notifications.cancelScheduledNotificationAsync(n.identifier);
      }
    }
  } catch {
    // ignore
  }
}

// ─── Recordatorio diario por hora con deep-link a una pantalla ────────────────
// Agenda una notificación local que se repite cada día a `hour:minute`. El tap
// la abre directo en `route` (lo lee el listener de app/_layout.tsx → WS-7).
// Reusa el mismo patrón scheduleNotificationAsync del recordatorio de check-in.
//
// Ej.: meditación matutina 6:30am →
//   scheduleDailyRoutineReminder({ title:'MEDITACIÓN MATUTINA', body:'Agradece y crea tu día.', hour:6, minute:30, route:'/bienestar/meditacion' })
export interface DailyRoutineReminder {
  title:   string;
  body:    string;
  hour:    number;          // 0–23
  minute?: number;          // 0–59 (default 0)
  route:   string;          // deep-link interno (ej. '/bienestar/meditacion')
  /** datos extra opcionales que viajan en la notificación */
  data?:   Record<string, unknown>;
}

export async function scheduleDailyRoutineReminder(
  reminder: DailyRoutineReminder,
): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: reminder.title,
        body:  reminder.body,
        sound: true,
        // `route` lo consume addNotificationResponseReceivedListener (WS-7).
        data:  { route: reminder.route, ...(reminder.data ?? {}) },
      },
      trigger: {
        type:   Notifications.SchedulableTriggerInputTypes.DAILY,
        hour:   reminder.hour,
        minute: reminder.minute ?? 0,
      },
    });
    return id;
  } catch (err) {
    console.warn('[Notifications] scheduleDailyRoutineReminder error:', err);
    return null;
  }
}

// ─── Followup de accountability (24h) ─────────────────────────────────────────
// Agenda UNA notificación local (no se repite) a `delaySeconds` (default 24h) con
// deep-link a `route`. Para el loop de accountability: tras comprometerse a un plan,
// al día siguiente Polaris pregunta si lo ejecutó. Reusa el mismo shape de
// content.data que scheduleDailyRoutineReminder → lo consume el listener de _layout.
//
// Ej.: tras confirmar el plan de acción →
//   scheduleAccountabilityFollowup({ title:'ACCOUNTABILITY', body:'Ayer te comprometiste. ¿Lo ejecutaste hoy?', route:'/perfil/cliente' })
export interface AccountabilityFollowup {
  title:         string;
  body:          string;
  route:         string;          // deep-link interno (ej. '/perfil/cliente')
  delaySeconds?: number;          // default 86400 (24h)
  /** datos extra opcionales que viajan en la notificación */
  data?:         Record<string, unknown>;
}

export async function scheduleAccountabilityFollowup(
  followup: AccountabilityFollowup,
): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    const seconds = Math.max(1, Math.round(followup.delaySeconds ?? 86_400));
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: followup.title,
        body:  followup.body,
        sound: true,
        // `route` lo consume addNotificationResponseReceivedListener (WS-7).
        data:  { route: followup.route, ...(followup.data ?? {}) },
      },
      trigger: {
        type:    Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds,
      },
    });
    return id;
  } catch (err) {
    console.warn('[Notifications] scheduleAccountabilityFollowup error:', err);
    return null;
  }
}

// ─── Recordatorios agendados por hábito (reconstrucción de estado) ────────────
// Las notificaciones agendadas PERSISTEN en el SO entre reinicios de la app, pero
// el estado en memoria de la pantalla no. Esto lee el SO (fuente de verdad) y
// devuelve un mapa habitId → notificationId para rehidratar los toggles al cargar.
export async function getScheduledRemindersByHabit(): Promise<Record<string, string>> {
  if (Platform.OS === 'web') return {};
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const map: Record<string, string> = {};
    for (const n of scheduled) {
      const habitId = (n.content?.data as { habitId?: string } | undefined)?.habitId;
      if (habitId) map[habitId] = n.identifier;
    }
    return map;
  } catch {
    return {};
  }
}

// ─── Cancelar un recordatorio puntual por id ──────────────────────────────────
export async function cancelScheduledNotification(id: string): Promise<void> {
  if (Platform.OS === 'web' || !id) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch {
    // ignore
  }
}

// ─── Última respuesta de notificación ────────────────────────────────────────
// Usa Notifications.useLastNotificationResponse() en el componente que lo necesite.
// Al tap en la notificación de check-in → router.push('/checkin')
export { Notifications };
