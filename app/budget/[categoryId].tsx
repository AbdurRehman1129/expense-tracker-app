import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import ExpenseListItem from '@/components/ExpenseListItem';
import { ReportButtons } from '@/components/ReportButtons';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/contexts/ThemeContext';
import { getAllBudgetsWithCategory, BudgetWithCategory } from '@/db/budgets';
import { deleteExpense, getExpensesPage } from '@/db/expenses';
import { Expense } from '@/types';
import { monthRange } from '@/utils/date';
import { confirmDelete, handleBalanceError } from '@/utils/dialogs';
import { formatMoney, round2 } from '@/utils/money';
import { openExpenseEditor } from '@/utils/navigation';
import { scheduleDailyReminder } from '@/utils/notifications';

export default function BudgetScreen() {
  const params = useLocalSearchParams<{ categoryId: string; offset?: string }>();
  const categoryId = Number(params.categoryId);
  const { colors } = useTheme();
  const [offset, setOffset] = useState(Number(params.offset) || 0);
  const [budget, setBudget] = useState<BudgetWithCategory | null>(null);
  const [rows, setRows] = useState<Expense[]>([]);

  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const { start, end } = monthRange(month.getFullYear(), month.getMonth());
  const label = month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const load = useCallback(() => {
    getAllBudgetsWithCategory().then((all) => setBudget(all.find((b) => b.category_id === categoryId) ?? null)).catch(console.error);
    getExpensesPage({ categoryId, start, end, limit: -1 }).then(setRows).catch(console.error);
  }, [categoryId, start, end]);
  useFocusEffect(load);

  if (!budget) return null;
  const spent = round2(rows.reduce((sum, r) => sum + r.amount, 0));
  const left = round2(budget.monthly_limit - spent);

  const remove = (id: number) =>
    confirmDelete('Delete expense', 'This cannot be undone.', async () => {
      try {
        await deleteExpense(id);
        load();
        scheduleDailyReminder().catch(console.error);
      } catch (error) {
        if (!handleBalanceError(error)) console.error(error);
      }
    });

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
      <Stack.Screen options={{ title: budget.category_name }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Button title="◀" variant="ghost" onPress={() => setOffset(offset - 1)} />
        <AppText style={{ fontWeight: '700' }}>{label}</AppText>
        <Button title="▶" variant="ghost" onPress={() => setOffset(offset + 1)} />
      </View>
      <View style={{ backgroundColor: left < 0 ? '#dc2626' : '#2563eb', borderRadius: 10, padding: 14 }}>
        <AppText style={{ color: '#fff', fontSize: 12 }}>{left < 0 ? 'Over budget by' : 'Remaining'}</AppText>
        <AppText style={{ color: '#fff', fontSize: 24, fontWeight: '800' }}>{formatMoney(Math.abs(left))}</AppText>
        <AppText style={{ color: '#fff', fontSize: 12 }}>Spent {formatMoney(spent)} of {formatMoney(budget.monthly_limit)}</AppText>
      </View>
      <ReportButtons
        report={{
          title: `Budget ${budget.category_name}`,
          subtitle: label,
          summary: [['Limit', budget.monthly_limit], ['Spent', spent], ['Remaining', left]],
          headers: ['Date', 'Note', 'Payment', 'Amount'],
          rows: [...rows].reverse().map((r) => [r.date, r.note ?? '', r.payment_method ?? '', r.amount]),
        }}
      />
      <View>
        {rows.length === 0 ? (
          <AppText style={{ color: colors.textMuted, textAlign: 'center' }}>No expenses this month.</AppText>
        ) : (
          rows.map((e) => (
            <ExpenseListItem key={e.id} expense={e} categoryName={budget.category_name} onEdit={openExpenseEditor} onDelete={remove} />
          ))
        )}
      </View>
    </ScrollView>
  );
}
