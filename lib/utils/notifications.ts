import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { t } from '@/lib/i18n';

// Configure how notifications appear when app is in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * Request notification permission from the OS.
 * On iOS, this triggers Apple's permission dialog (only once — subsequent
 * calls return the cached result).
 * Returns true if permission was granted.
 */
export async function requestNotificationPermission(): Promise<boolean> {
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;

  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

/**
 * Check if notification permission is currently granted.
 */
export async function hasNotificationPermission(): Promise<boolean> {
  const { status } = await Notifications.getPermissionsAsync();
  return status === 'granted';
}

/**
 * Schedule or cancel the daily reminder notification.
 * Fires every day at 8 PM local time.
 */
export async function scheduleDailyReminder(enabled: boolean): Promise<void> {
  // Cancel any existing daily reminders
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of scheduled) {
    if (n.content.data?.type === 'daily_reminder') {
      await Notifications.cancelScheduledNotificationAsync(n.identifier);
    }
  }

  if (!enabled) return;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: t('notif.dailyTitle'),
      body: t('notif.dailyBody'),
      data: { type: 'daily_reminder' },
      ...(Platform.OS === 'android' && { channelId: 'reminders' }),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: 20,
      minute: 0,
    },
  });
}

/**
 * Schedule or cancel the weekly report notification.
 * Fires every Sunday at 10 AM local time.
 */
export async function scheduleWeeklyReport(enabled: boolean): Promise<void> {
  // Cancel any existing weekly reports
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of scheduled) {
    if (n.content.data?.type === 'weekly_report') {
      await Notifications.cancelScheduledNotificationAsync(n.identifier);
    }
  }

  if (!enabled) return;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: t('notif.weeklyTitle'),
      body: t('notif.weeklyBody'),
      data: { type: 'weekly_report' },
      ...(Platform.OS === 'android' && { channelId: 'reminders' }),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      weekday: 1, // Sunday
      hour: 10,
      minute: 0,
    },
  });
}

/**
 * Schedule a monthly reminder the day before a recurring payment's billing day.
 * Uses the Convex payment ID as the notification identifier so it can be cancelled later.
 */
export async function scheduleRecurringReminder(paymentId: string, name: string, billingDay: number): Promise<void> {
  const reminderDay = Math.max(1, billingDay - 1);
  const clampedDay = Math.min(reminderDay, 28); // clamp so it fires in Feb too

  await Notifications.scheduleNotificationAsync({
    identifier: `recurring_${paymentId}`,
    content: {
      title: t('notif.renewTitle', { name }),
      body: t('notif.renewBody', { name }),
      data: { type: 'recurring_reminder', paymentId, name, billingDay },
      ...(Platform.OS === 'android' && { channelId: 'reminders' }),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
      day: clampedDay,
      hour: 9,
      minute: 0,
      repeats: true,
    },
  });
}

/**
 * Cancel a recurring payment's reminder notification.
 */
export async function cancelRecurringReminder(paymentId: string): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(`recurring_${paymentId}`);
  } catch {
    // ignore if not found
  }
}

/**
 * Cancel all scheduled notifications (when user turns off master toggle).
 */
/**
 * Free-trial reminder: the paywall promises "In 2 days — Reminder", so after a
 * trial purchase we schedule one local notification 2 days later (1 day before
 * Apple charges). Asks for notification permission if not granted yet.
 */
const TRIAL_REMINDER_ID = 'trial_ending_reminder';

export async function scheduleTrialEndingReminder(fireAt?: number): Promise<void> {
  try {
    const granted = await requestNotificationPermission();
    if (!granted) return;
    const when = fireAt ?? Date.now() + 2 * 24 * 60 * 60 * 1000;
    if (when <= Date.now()) return;
    await Notifications.cancelScheduledNotificationAsync(TRIAL_REMINDER_ID).catch(() => {});
    await Notifications.scheduleNotificationAsync({
      identifier: TRIAL_REMINDER_ID,
      content: {
        title: t('notif.trialEndingTitle'),
        body: t('notif.trialEndingBody'),
        data: { type: 'trial_reminder', fireAt: when },
        ...(Platform.OS === 'android' && { channelId: 'reminders' }),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(when),
      },
    });
  } catch {
    // A missing reminder must never break the purchase flow
  }
}

export async function cancelAllNotifications(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

/**
 * After the app language changes, re-create already scheduled reminders so
 * their text is in the new language. Only touches reminders that exist.
 */
export async function relocalizeScheduledNotifications(): Promise<void> {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const types = new Set(scheduled.map((n) => n.content.data?.type));
    if (types.has('daily_reminder')) await scheduleDailyReminder(true);
    if (types.has('weekly_report')) await scheduleWeeklyReport(true);
    for (const n of scheduled) {
      const d = n.content.data as any;
      if (d?.type === 'trial_reminder' && d.fireAt) {
        await scheduleTrialEndingReminder(Number(d.fireAt));
      }
      if (d?.type === 'recurring_reminder' && d.paymentId && d.name && d.billingDay) {
        await cancelRecurringReminder(String(d.paymentId));
        await scheduleRecurringReminder(String(d.paymentId), String(d.name), Number(d.billingDay));
      }
    }
  } catch {
    // ignore — reminders keep their old text
  }
}
