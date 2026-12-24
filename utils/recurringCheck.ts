import { withBudgetAlert } from '@/utils/budgetAlert';
import { Alert } from 'react-native';
import {
  getDueRecurringExpenses,
  markNotifiedToday,
  confirmRecurringDue,
} from '@/db/recurringExpenses';
import { getAllCategories } from '@/db/categories';
import { sendRecurringDueNotification } from '@/utils/notifications';
import { todayString } from '@/utils/date';
import { getMissedDueDates } from '@/utils/recurringDates';
import { formatMoney } from '@/utils/money';
import { handleBalanceError } from '@/utils/dialogs';

export async function checkAndPromptRecurringExpenses() {
  const dueItems = await getDueRecurringExpenses();
  if (dueItems.length === 0) return;

  const categories = await getAllCategories();
  const today = todayString();

  for (const item of dueItems) {
    const categoryName = categories.find((c) => c.id === item.category_id)?.name ?? 'Expense';
    const missed = getMissedDueDates(item, today);
    if (missed.length === 0) continue;

    await sendRecurringDueNotification(categoryName, item.amount);
    await markNotifiedToday(item.id);

    const message =
      missed.length === 1
        ? `${categoryName} — ${formatMoney(item.amount)} is due. Add it now?`
        : `${categoryName} — ${formatMoney(item.amount)}: ${missed.length} payments are due ` +
          `(since ${missed[0]}). Add all ${missed.length}?`;

    await new Promise<void>((resolve) => {
      Alert.alert(
        'Recurring Payment Due',
        message,
        [
          {
            text: 'Skip',
            style: 'cancel',
            onPress: () => resolve(),
          },
          {
            text: missed.length === 1 ? 'Add' : `Add all (${missed.length})`,
            onPress: async () => {
              try {
                // All the missed payments and the new due date are saved together, or not at all.
                await withBudgetAlert(() => confirmRecurringDue(item, missed));
              } catch (err) {
                // Balance too low: nothing was added and the payment stays due.
                if (!handleBalanceError(err)) {
                  console.error('Failed to add recurring expense:', err);
                  Alert.alert('Could not add', 'Something went wrong while adding the recurring expense.');
                }
              }
              resolve();
            },
          },
        ],
        { cancelable: false }
      );
    });
  }
}
