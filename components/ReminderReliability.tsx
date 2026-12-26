import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Linking, Platform, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/contexts/ThemeContext';
import { sendTestReminder } from '@/utils/notifications';

const BRAND_STEPS: [RegExp, string][] = [
  [/xiaomi|redmi|poco/i, 'App info → Autostart: on. Battery saver → No restrictions.'],
  [/oppo|realme|oneplus/i, 'App info → Battery usage → allow background activity and auto launch.'],
  [/vivo|iqoo/i, 'Battery → Background power consumption → allow. Turn on Autostart.'],
  [/samsung/i, 'App info → Battery → Unrestricted.'],
  [/huawei|honor/i, 'Battery → App launch → Manage manually, all three switches on.'],
  [/infinix|tecno|itel/i, 'Phone Master → Auto-start: allow. App info → Battery → Unrestricted.'],
];

const openScreen = (action: string) => Linking.sendIntent(action).catch(() => Linking.openSettings());

export function ReminderReliability() {
  const { colors } = useTheme();
  const [allowed, setAllowed] = useState(true);
  const brand = String((Platform.constants as { Brand?: string }).Brand ?? '');
  const steps = BRAND_STEPS.find(([re]) => re.test(brand))?.[1] ?? 'App info → Battery → Unrestricted.';

  const check = useCallback(() => {
    Notifications.getPermissionsAsync().then((p) => setAllowed(p.granted)).catch(console.error);
  }, []);

  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && check());
    return () => sub.remove();
  }, [check]);

  const test = async () => {
    try {
      await sendTestReminder();
      Alert.alert('Test scheduled', 'Close the app. A reminder is due in 1 minute. Tap it to see how late it arrived.');
    } catch (error) {
      console.error(error);
      Alert.alert('Could not schedule', 'Please try again.');
    }
  };

  return (
    <View style={{ gap: 8, paddingHorizontal: 16, marginTop: 8 }}>
      {!allowed && (
        <View style={{ gap: 6 }}>
          <AppText style={{ color: colors.danger }}>Notifications are turned off for this app.</AppText>
          <Button title="Open settings" variant="danger" onPress={() => Linking.openSettings()} />
        </View>
      )}
      <AppText style={{ fontWeight: '700' }}>Make reminders reliable</AppText>
      <AppText style={{ fontSize: 12, color: colors.textMuted }}>{steps}</AppText>
      {Platform.OS === 'android' && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button style={{ flex: 1 }} title="⏰ Exact alarms" onPress={() => openScreen('android.settings.REQUEST_SCHEDULE_EXACT_ALARM')} />
          <Button style={{ flex: 1 }} title="🔋 Battery" variant="warning" onPress={() => openScreen('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS')} />
        </View>
      )}
      <Button title="Send test reminder in 1 minute" variant="success" onPress={test} />
    </View>
  );
}
