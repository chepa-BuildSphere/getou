/**
 * Rappels locaux personnalisés de paiement d'épargne — GERETOU
 * Planifie les notifications sur le téléphone avec les détails saisis par l'utilisateur.
 */

import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { SchedulableTriggerInputTypes } from 'expo-notifications';
import type { SavingsReminder } from '../../types/database';
import { savingsReminderTimestamp } from './savingsReminderCore';
import { getAlertPrefs } from '../storage/prefs';
import { maskAmounts } from '../alerts/alertCore';
import { formatFCFA } from '../../theme/tokens';
import { initDeadlineNotifications, notificationsSupported } from '../agenda/deadlineNotifications';

export const SAVINGS_NOTIFICATION_KIND = 'savings_reminder';
const CHANNEL_ID = 'epargne';

async function ensureChannelAndPermission(): Promise<boolean> {
  if (!notificationsSupported) return false;
  await initDeadlineNotifications();
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Rappels Épargne',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

export async function scheduleSavingsReminderNotification(
  r: SavingsReminder
): Promise<string | null> {
  if (!notificationsSupported || !r.is_active) return null;
  const prefs = await getAlertPrefs();
  if (!prefs.savingsReminders) return null;

  const when = savingsReminderTimestamp(r.remind_date, r.remind_time);
  if (when.getTime() <= Date.now()) return null;
  if (!(await ensureChannelAndPermission())) return null;

  const bodyParts: string[] = [`Montant prévu : ${formatFCFA(r.amount)}`];
  if (r.project_title) bodyParts.push(`Projet : ${r.project_title}`);
  if (r.account_name) bodyParts.push(`Vers : ${r.account_name}`);
  if (r.message) bodyParts.push(r.message);

  return Notifications.scheduleNotificationAsync({
    content: {
      title: maskAmounts(`Épargne à verser : ${r.title}`, prefs.hideAmounts),
      body: maskAmounts(bodyParts.join(' · '), prefs.hideAmounts),
      data: { kind: SAVINGS_NOTIFICATION_KIND, reminderId: r.id },
    },
    trigger: { type: SchedulableTriggerInputTypes.DATE, date: when, channelId: CHANNEL_ID },
  });
}

export async function cancelSavingsReminderNotification(
  notificationId: string | null | undefined
): Promise<void> {
  if (!notificationsSupported || !notificationId) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    // Déjà déclenchée ou annulée
  }
}

export function listenSavingsReminderTaps(onOpen: (reminderId: string) => void): () => void {
  if (!notificationsSupported) return () => {};
  const handle = (r: Notifications.NotificationResponse | null) => {
    const data = r?.notification.request.content.data as
      | { kind?: string; reminderId?: string }
      | undefined;
    if (data?.kind === SAVINGS_NOTIFICATION_KIND && data.reminderId) {
      onOpen(data.reminderId);
    }
  };
  Notifications.getLastNotificationResponseAsync().then(handle).catch(() => {});
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}
