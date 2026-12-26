import '@/utils/notificationTask';
import 'react-native-get-random-values';
import {
  DarkTheme,
  DefaultTheme,
  Theme,
  ThemeProvider as NavigationThemeProvider,
} from '@react-navigation/native';
import { GoogleBackupProvider } from '@/contexts/GoogleBackupContext';
import { Stack, router, useRootNavigationState } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Alert, AppState, View, ActivityIndicator } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import 'react-native-reanimated';
import * as Notifications from 'expo-notifications';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { initDatabase } from '@/db/schema';
import { getSetting } from '@/db/settings';
import {
  AppThemeProvider,
  ThemePreference,
  isThemePreference,
  useTheme,
} from '@/contexts/ThemeContext';
import {
  requestNotificationPermissions,
  registerNotificationCategories,
  scheduleDailyReminder,
  snoozeFromNotification,
} from '@/utils/notifications';
import { checkAndPromptRecurringExpenses } from '@/utils/recurringCheck';
import { checkSadqaReminder } from '@/utils/sadqaReminderCheck';

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function RootLayout() {
  const systemScheme = useColorScheme();
  const [dbReady, setDbReady] = useState(false);
  const [themePreference, setThemePreference] = useState<ThemePreference>('system');

  useEffect(() => {
    initDatabase()
      .then(async () => {
        // Read the saved theme in the same step, so the first real frame is already correct.
        const saved = await getSetting('theme_preference');
        if (isThemePreference(saved)) setThemePreference(saved);
        setDbReady(true);
      })
      .then(() => registerNotificationCategories())
      .then(() => scheduleDailyReminder())
      .then(() => checkAndPromptRecurringExpenses())
      .then(() => checkSadqaReminder())
      .catch((err) => console.error('Database init failed:', err));
    requestNotificationPermissions().catch(console.error);

    const appState = AppState.addEventListener('change', (state) => {
      // Tables may not exist yet on the very first launch; the start-up chain covers that.
      if (state === 'active') scheduleDailyReminder().catch(console.error);
    });
    return () => appState.remove();
  }, []);

  if (!dbReady) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: systemScheme === 'dark' ? '#0B0F14' : '#FFFFFF',
        }}
      >
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <AppThemeProvider initialPreference={themePreference}>
      <KeyboardProvider>
        <GoogleBackupProvider>
          <ThemedNavigation />
        </GoogleBackupProvider>
      </KeyboardProvider>
    </AppThemeProvider>
  );
}

function ThemedNavigation() {
  const { colors, scheme } = useTheme();
  // Covers taps while the app is running and the tap that started it.
  const response = Notifications.useLastNotificationResponse();
  const navigationKey = useRootNavigationState()?.key;

  useEffect(() => {
    if (!response || !navigationKey) return;
    Notifications.clearLastNotificationResponseAsync().catch(console.error);
    // Android keeps a notification on screen after a button press, so remove it ourselves.
    Notifications.dismissNotificationAsync(response.notification.request.identifier).catch(console.error);
    const testAt = response.notification.request.content.data?.testAt;
    if (typeof testAt === 'number') {
      const late = Math.max(0, Math.round((response.notification.date - testAt) / 1000));
      Alert.alert('Test result', `The reminder arrived ${late} seconds after its scheduled time.`);
    } else if (response.actionIdentifier === 'snooze') {
      snoozeFromNotification(response.notification.request.identifier).catch(console.error);
    } else {
      router.push('/(tabs)/add-expense');
    }
  }, [response, navigationKey]);

  const navigationTheme: Theme = {
    ...(scheme === 'dark' ? DarkTheme : DefaultTheme),
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.text,
      border: colors.border,
      notification: colors.danger,
    },
  };

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
        <Stack.Screen name="income" options={{ title: 'Income' }} />
        <Stack.Screen name="donation-due" options={{ title: 'Log Donation' }} />
        <Stack.Screen name="budgets" options={{ title: 'Budgets' }} />
        <Stack.Screen name="recurring-expenses" options={{ title: 'Recurring Expenses' }} />
        <Stack.Screen name="backup" options={{ title: 'Backup & Restore' }} />
        <Stack.Screen name="project/[id]" options={{ title: 'Project' }} />
        <Stack.Screen name="project/add/[id]" options={{ title: 'Add Project Expense' }} />
        <Stack.Screen name="budget/[categoryId]" options={{ title: 'Budget' }} />
        <Stack.Screen name="spending" options={{ title: 'Spending' }} />
        <Stack.Screen name="category/[id]" options={{ title: 'Category' }} />
        <Stack.Screen name="donations/[type]" options={{ title: 'Donations' }} />
        <Stack.Screen name="history" options={{ title: 'History' }} />
        <Stack.Screen name="edit/expense/[id]" options={{ title: 'Edit Expense' }} />
        <Stack.Screen name="edit/income/[id]" options={{ title: 'Edit Income' }} />
        <Stack.Screen name="edit/donation/[id]" options={{ title: 'Edit Donation' }} />
        <Stack.Screen name="edit/due/[id]" options={{ title: 'Edit Pledge' }} />
        <Stack.Screen name="edit/recurring/[id]" options={{ title: 'Edit Recurring Expense' }} />
      </Stack>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
    </NavigationThemeProvider>
  );
}
