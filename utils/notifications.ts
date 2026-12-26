import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { getSetting } from '@/db/settings';
import { hasExpenseLoggedToday } from '@/db/expenses';
import { toDateString } from '@/utils/date';
import { formatMoney } from '@/utils/money';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const REMINDER_CHANNEL = 'daily-reminder';
const ALERT_CHANNEL = 'alerts';
const DAILY_REMINDER_CATEGORY = 'daily-reminder-actions';

export async function requestNotificationPermissions() {
  // Channels come first: Android 13 only shows the permission prompt once one exists.
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
      name: 'Daily reminder',
      importance: Notifications.AndroidImportance.HIGH,
    });
    await Notifications.setNotificationChannelAsync(ALERT_CHANNEL, {
      name: 'Alerts',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') await Notifications.requestPermissionsAsync();
}

/** Registers the "Log Now" / "Snooze" action buttons shown on the daily reminder. Call once at startup. */
export async function registerNotificationCategories() {
  await Notifications.setNotificationCategoryAsync(DAILY_REMINDER_CATEGORY, [
    { identifier: 'log-now', buttonTitle: '📝 Log Now', options: { opensAppToForeground: true } },
    { identifier: 'snooze', buttonTitle: '⏰ Snooze 1h', options: { opensAppToForeground: false } },
  ]);
}

export async function sendBudgetExceededNotification(categoryName: string, spent: number, limit: number) {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Budget Exceeded',
      body: `You've spent ${formatMoney(spent)} on ${categoryName} this month — over your ${formatMoney(limit)} budget.`,
    },
    trigger: { channelId: ALERT_CHANNEL },
  });
}
export async function sendRecurringDueNotification(categoryName: string, amount: number) {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Recurring Payment Due',
      body: `Your recurring payment for ${categoryName} (${formatMoney(amount)}) is due. Open the app to add it.`,
    },
    trigger: { channelId: ALERT_CHANNEL },
  });
}

export async function sendSadqaReminderNotification() {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Sadqa Reminder',
      body: "You haven't logged any Sadqa last month. Consider giving something this month.",
    },
    trigger: { channelId: ALERT_CHANNEL },
  });
}

const REMINDER_DAYS = 14;
let queue: Promise<void> = Promise.resolve();

async function rebuildReminders() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  // "daily-" also matches the single reminder used by older versions.
  for (const n of scheduled) {
    if (n.identifier.startsWith('daily-')) await Notifications.cancelScheduledNotificationAsync(n.identifier);
  }
  if ((await getSetting('reminder_enabled')) !== 'true') return;

  const [hh, mm] = ((await getSetting('reminder_time')) ?? '21:00').split(':').map((n) => parseInt(n, 10));
  const loggedToday = await hasExpenseLoggedToday();
  const now = new Date();

  for (let day = 0; day < REMINDER_DAYS; day++) {
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, hh, mm);
    if (target.getTime() <= now.getTime() || (day === 0 && loggedToday)) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: `daily-${toDateString(target)}`,
      content: {
        title: 'Log Today\u2019s Expenses',
        body: "Don't forget to add today's spending to your tracker.",
        categoryIdentifier: DAILY_REMINDER_CATEGORY,
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: target, channelId: REMINDER_CHANNEL },
    });
  }
}

/**
 * Rebuilds the next 14 daily reminders, so they keep arriving even if the app isn't opened.
 * Call on launch, on resume, after settings changes and after adding or deleting an expense.
 * Calls are queued so two rebuilds never overlap.
 */
export function scheduleDailyReminder(): Promise<void> {
  queue = queue.catch(() => {}).then(rebuildReminders);
  return queue;
}

/** Schedules a one-time snoozed reminder `minutes` from now. */
export async function scheduleSnoozeReminder(minutes: number) {
  await Notifications.scheduleNotificationAsync({
    identifier: 'snooze-reminder',
    content: {
      title: 'Log Today\u2019s Expenses',
      body: "Snoozed reminder — don't forget to add today's spending.",
      categoryIdentifier: DAILY_REMINDER_CATEGORY,
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(Date.now() + minutes * 60_000), channelId: REMINDER_CHANNEL },
  });
}

/**
 * Snoozes without opening the app and confirms with a notification.
 * Safe to call twice for one tap (background task and in-app listener).
 */
export async function snoozeFromNotification(notificationId?: string) {
  if (notificationId) await Notifications.dismissNotificationAsync(notificationId);
  await scheduleSnoozeReminder(60);
  const until = new Date(Date.now() + 60 * 60_000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  // A fixed identifier means a repeat call replaces the message instead of adding one.
  await Notifications.scheduleNotificationAsync({
    identifier: 'snooze-confirm',
    content: { title: '✅ Reminder snoozed', body: `We'll remind you again at about ${until}.` },
    trigger: { channelId: ALERT_CHANNEL },
  });
}

export async function sendTestReminder() {
  await requestNotificationPermissions();
  const date = new Date(Date.now() + 60_000);
  await Notifications.scheduleNotificationAsync({
    identifier: 'test-reminder',
    content: { title: 'Test reminder', body: 'Tap to see the delay.', data: { testAt: date.getTime() } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: REMINDER_CHANNEL },
  });
}
