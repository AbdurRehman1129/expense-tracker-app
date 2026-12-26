import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { snoozeFromNotification } from './notifications';

const TASK = 'notification-action-task';

// Android runs this for button taps while the app is in the background or closed.
// It must be defined at module level, so it exists before any screen is shown.
TaskManager.defineTask(TASK, async ({ data, error }) => {
  if (error) return console.error(error);
  const response = data as unknown as Partial<Notifications.NotificationResponse>;
  if (response?.actionIdentifier === 'snooze') {
    await snoozeFromNotification(response.notification?.request.identifier).catch(console.error);
  }
});

Notifications.registerTaskAsync(TASK).catch(console.error);
