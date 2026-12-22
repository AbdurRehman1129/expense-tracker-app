import { Alert } from 'react-native';
import { router } from 'expo-router';
import { isDbError } from '@/db/errors';
import { formatMoney } from '@/utils/money';

/** "Are you sure?" popup for destructive actions. */
export function confirmDelete(title: string, message: string, onConfirm: () => void | Promise<void>) {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => void onConfirm() },
  ]);
}

/** Success popup that runs `then` when dismissed (e.g. go back to the list). */
export function notifySaved(message: string, then: () => void) {
  Alert.alert('Saved', message, [{ text: 'OK', onPress: then }], { onDismiss: then });
}

/**
 * Explains a balance problem raised by the data layer. Returns true if `err`
 * was one of them (so the caller should stop and not show a generic error).
 */
export function handleBalanceError(err: unknown): boolean {
  if (isDbError(err, 'NO_INCOME')) {
    Alert.alert(
      'Add income first',
      'You have no income logged yet. Add your income before adding expenses.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Add Income', onPress: () => router.push('/income') },
      ]
    );
    return true;
  }

  if (isDbError(err, 'INSUFFICIENT_BALANCE')) {
    const { available, needed, shortBy } = err.details;
    Alert.alert(
      'Balance too low',
      `Available balance: ${formatMoney(available)}\n` +
        `Needed: ${formatMoney(needed)} (short by ${formatMoney(shortBy)})\n\n` +
        'Add income or lower the amount.',
      [
        { text: 'Edit amount', style: 'cancel' },
        { text: 'Add Income', onPress: () => router.push('/income') },
      ]
    );
    return true;
  }

  if (isDbError(err, 'INCOME_IN_USE')) {
    Alert.alert(
      "Can't change this income",
      `${formatMoney(err.details.shortBy)} of it has already been spent, so your balance would go below zero. ` +
        'Remove or lower those expenses first.'
    );
    return true;
  }

  return false;
}
