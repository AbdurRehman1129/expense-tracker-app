import { useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { AvailableBalanceHint } from '@/components/AvailableBalanceHint';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { DateInputField } from '@/components/ui/DateInputField';
import { FormScrollView } from '@/components/ui/FormScrollView';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { AppColors } from '@/constants/colors';
import { PAYMENT_OPTIONS } from '@/constants/options';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { getBudgetForCategory } from '@/db/budgets';
import { getAllCategories } from '@/db/categories';
import { addDonation } from '@/db/donations';
import { getRemaining } from '@/db/donationDues';
import { isDbError } from '@/db/errors';
import { addExpense, getExpensesByCategory } from '@/db/expenses';
import { getProject, Project } from '@/db/projects';
import { Category } from '@/types';
import { getMonthRange, todayString } from '@/utils/date';
import { handleBalanceError } from '@/utils/dialogs';
import { formatMoney } from '@/utils/money';
import { scheduleDailyReminder, sendBudgetExceededNotification } from '@/utils/notifications';

export default function AddProjectExpenseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const styles = useThemedStyles(makeStyles);
  const [project, setProject] = useState<Project | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState(0);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayString);
  const [payment, setPayment] = useState('Cash');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getProject(Number(id)).then(setProject).catch(console.error);
      getAllCategories().then(setCategories).catch(console.error);
    }, [id])
  );

  if (!project) return null;

  const save = async () => {
    const value = Number(amount);
    if (!(value > 0) || !categoryId) {
      Alert.alert('Missing details', 'Enter an amount above 0 and pick a category.');
      return;
    }
    setSaving(true);
    try {
      const expense = { amount: value, category_id: categoryId, date, note: note.trim() || undefined, payment_method: payment, project_id: project.id };
      // A Sadqa project also records a donation; both are saved in one transaction.
      if (project.is_sadqa) await addDonation({ ...expense, type: 'sadqa', recipient: project.name });
      else await addExpense(expense);
    } catch (error) {
      setSaving(false);
      if (handleBalanceError(error)) return;
      if (isDbError(error, 'INSUFFICIENT_DUE')) {
        const left = await getRemaining('sadqa');
        Alert.alert('Not enough Sadqa', `Sadqa remaining is ${formatMoney(left)}.`, [
          { text: 'Edit amount', style: 'cancel' },
          { text: 'Log Sadqa', onPress: () => router.push('/donation-due') },
        ]);
        return;
      }
      console.error(error);
      Alert.alert('Could not save', 'Please try again.');
      return;
    }

    router.back();
    // The expense is saved; a failing notification must not look like a failed save.
    try {
      const budget = await getBudgetForCategory(categoryId);
      if (budget && date >= getMonthRange().start && date <= getMonthRange().end) {
        const { start, end } = getMonthRange();
        const spent = (await getExpensesByCategory(start, end)).find((c) => c.category_id === categoryId)?.total ?? 0;
        if (spent > budget.monthly_limit && spent - value <= budget.monthly_limit) {
          const name = categories.find((c) => c.id === categoryId)?.name ?? '';
          await sendBudgetExceededNotification(name, spent, budget.monthly_limit);
        }
      }
      await scheduleDailyReminder();
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <FormScrollView>
      <View style={styles.content}>
        <AppText style={styles.title}>{project.name}{project.is_sadqa ? ' · Sadqa funded' : ''}</AppText>
        <TextField style={styles.input} placeholder="Amount" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
        <AvailableBalanceHint amount={amount} />
        <SelectField value={categoryId} options={categories.map((c) => ({ label: c.name, value: c.id }))} onChange={setCategoryId} placeholder="Select category" title="Category" />
        <DateInputField value={date} onChange={setDate} />
        <SelectField value={payment} options={PAYMENT_OPTIONS} onChange={setPayment} title="Payment method" />
        <TextField style={styles.input} placeholder="Note (optional)" value={note} onChangeText={setNote} />
        <Button title="Save expense" variant="success" onPress={save} loading={saving} />
      </View>
    </FormScrollView>
  );
}

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
    content: { padding: 16, gap: 10 },
    title: { fontSize: 16, fontWeight: '700' },
    input: { borderWidth: 1, borderColor: c.border, borderRadius: 8, padding: 12 },
  });
