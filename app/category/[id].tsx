import { useCallback, useState } from 'react';
import { FlatList } from 'react-native';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import ExpenseListItem from '@/components/ExpenseListItem';
import { AppText } from '@/components/ui/AppText';
import { deleteExpense, getExpensesPage } from '@/db/expenses';
import { Expense } from '@/types';
import { confirmDelete, handleBalanceError } from '@/utils/dialogs';
import { openExpenseEditor } from '@/utils/navigation';
import { scheduleDailyReminder } from '@/utils/notifications';

export default function CategoryScreen() {
  const { id, name, start, end } = useLocalSearchParams<{ id: string; name: string; start?: string; end?: string }>();
  const [rows, setRows] = useState<Expense[]>([]);

  const load = useCallback(() => {
    // -1 means "no limit" in SQLite: one category in one period is shown in full.
    getExpensesPage({ categoryId: Number(id), start, end, limit: -1 }).then(setRows).catch(console.error);
  }, [id, start, end]);
  useFocusEffect(load);

  const remove = (expenseId: number) =>
    confirmDelete('Delete expense', 'Are you sure?', async () => {
      try {
        await deleteExpense(expenseId);
        load();
        scheduleDailyReminder().catch(console.error);
      } catch (error) {
        if (!handleBalanceError(error)) console.error(error);
      }
    });

  return (
    <>
      <Stack.Screen options={{ title: name }} />
      <FlatList
        data={rows}
        keyExtractor={(e) => String(e.id)}
        renderItem={({ item }) => (
          <ExpenseListItem expense={item} categoryName={name} onDelete={remove} onEdit={openExpenseEditor} />
        )}
        ListEmptyComponent={<AppText style={{ textAlign: 'center', marginTop: 32 }}>No expenses here.</AppText>}
      />
    </>
  );
}
