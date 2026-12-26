import { useState, useCallback } from 'react';
import { View, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { DonutChart } from '@/components/charts/DonutChart';
import { getRemaining } from '@/db/donationDues';
import { openHistory } from '@/utils/navigation';

import { getTotalExpenses, getExpensesByCategory } from '@/db/expenses';
import { getTotalIncome } from '@/db/income';
import { getAvailableBalance } from '@/db/balance';
import { getDonationTotals } from '@/db/donations';
import { getMonthRange } from '@/utils/dateRanges';
import { getAllBudgetsWithCategory, BudgetWithCategory } from '@/db/budgets';
import { AppText } from '@/components/ui/AppText';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { AppColors } from '@/constants/colors';
import { formatMoney } from '@/utils/money';

type RangeMode = 'month' | 'all';
type CategoryTotal = { category_id: number; category_name: string; total: number };

export default function DashboardScreen() {
  const styles = useThemedStyles(makeStyles);
  const [mode, setMode] = useState<RangeMode>('month');
  const [offset, setOffset] = useState(0); // 0 = this month, -1 = last month
  const [totalExpense, setTotalExpense] = useState(0);
  const [totalIncome, setTotalIncome] = useState(0);
  const [available, setAvailable] = useState(0); // all-time, NOT affected by the month toggle
  const [donationTotals, setDonationTotals] = useState({ zakat: 0, sadqa: 0 });
  const [remaining, setRemaining] = useState({ zakat: 0, sadqa: 0 });
  const [categoryData, setCategoryData] = useState<CategoryTotal[]>([]);
  const [budgets, setBudgets] = useState<BudgetWithCategory[]>([]);

  const loadData = useCallback(async (currentMode: RangeMode) => {
    let start: string | undefined;
    let end: string | undefined;

    if (currentMode === 'month') {
      const range = getMonthRange(offset);
      start = range.start;
      end = range.end;
    }

    const [expense, income, zakat, sadqa, byCategory, budgetList, availableNow] = await Promise.all([
      getTotalExpenses(start, end),
      getTotalIncome(start, end),
      getDonationTotals('zakat', start, end),
      getDonationTotals('sadqa', start, end),
      getExpensesByCategory(start, end),
      getAllBudgetsWithCategory(),
      getAvailableBalance(),
    ]);

    const [zakatLeft, sadqaLeft] = await Promise.all([getRemaining('zakat'), getRemaining('sadqa')]);
    setRemaining({ zakat: zakatLeft, sadqa: sadqaLeft });
    setTotalExpense(expense);
    setTotalIncome(income);
    setDonationTotals({ zakat, sadqa});
    setCategoryData(byCategory);
    setBudgets(budgetList);
    setAvailable(availableNow);
  }, [offset]);

  useFocusEffect(
    useCallback(() => {
      loadData(mode);
    }, [mode, loadData])
  );

  const shownBalance = Math.max(0, available); // never show a negative balance

  return (
    <ScrollView style={styles.container}>
      <View style={styles.toggleRow}>
        <TouchableOpacity
          style={[styles.toggleButton, mode === 'month' && styles.toggleButtonActive]}
          onPress={() => {
            setMode('month');
            setOffset(0);
          }}
        >
          <AppText style={[styles.toggleText, mode === 'month' && styles.toggleTextActive]}>
            Month
          </AppText>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.toggleButton, mode === 'all' && styles.toggleButtonActive]}
          onPress={() => setMode('all')}
        >
          <AppText style={[styles.toggleText, mode === 'all' && styles.toggleTextActive]}>
            All Time
          </AppText>
        </TouchableOpacity>
      </View>

      {mode === 'month' && (
        <View style={styles.monthRow}>
          <TouchableOpacity onPress={() => setOffset(offset - 1)} hitSlop={12}>
            <AppText style={styles.monthArrow}>◀</AppText>
          </TouchableOpacity>
          <AppText style={styles.monthText}>
            {new Date(new Date().getFullYear(), new Date().getMonth() + offset, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </AppText>
          <TouchableOpacity onPress={() => setOffset(offset + 1)} hitSlop={12}>
            <AppText style={styles.monthArrow}>▶</AppText>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.mainCards}>
        <TouchableOpacity style={[styles.mainCard, { backgroundColor: '#16a34a' }]} onPress={() => openHistory('income')}>
          <AppText style={styles.mainCardLabel}>Income</AppText>
          <AppText numberOfLines={1} adjustsFontSizeToFit style={styles.mainCardAmount}>{formatMoney(totalIncome)}</AppText>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.mainCard, { backgroundColor: '#dc2626' }]} onPress={() => openHistory('expenses')}>
          <AppText style={styles.mainCardLabel}>Expense</AppText>
          <AppText numberOfLines={1} adjustsFontSizeToFit style={styles.mainCardAmount}>{formatMoney(totalExpense)}</AppText>
        </TouchableOpacity>
      </View>

      <View style={[styles.balanceCard, { backgroundColor: shownBalance > 0 ? '#2563eb' : '#6b7280' }]}>
        <AppText style={styles.balanceLabel}>Available Balance</AppText>
        <AppText numberOfLines={1} adjustsFontSizeToFit style={styles.balanceAmount}>{formatMoney(shownBalance)}</AppText>
        <AppText style={styles.balanceCaption}>All time: income minus expenses</AppText>
      </View>

      {available < 0 && (
        <View style={styles.warningBanner}>
          <AppText style={styles.warningText}>
            Your balance is {formatMoney(available)} because of older entries. Add at least{' '}
            {formatMoney(-available)} of income to keep adding expenses.
          </AppText>
        </View>
      )}

      <TouchableOpacity style={styles.incomeButton} onPress={() => router.push('/income')}>
        <AppText style={styles.incomeButtonText}>+ Log Income</AppText>
      </TouchableOpacity>

      <AppText style={styles.sectionTitle}>Donation Breakdown</AppText>
      <View style={styles.donationRow}>
        <TouchableOpacity style={[styles.donationCard, { backgroundColor: '#7c3aed' }]} onPress={() => router.push({ pathname: '/donations/[type]', params: { type: 'zakat' } })}>
          <AppText style={styles.donationLabel}>Zakat</AppText>
          <AppText numberOfLines={1} adjustsFontSizeToFit style={styles.donationAmount}>{formatMoney(donationTotals.zakat)}</AppText>
          <AppText style={styles.donationLabel}>Remaining: {formatMoney(remaining.zakat)}</AppText>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.donationCard, { backgroundColor: '#0891b2' }]} onPress={() => router.push({ pathname: '/donations/[type]', params: { type: 'sadqa' } })}>
          <AppText style={styles.donationLabel}>Sadqa</AppText>
          <AppText numberOfLines={1} adjustsFontSizeToFit style={styles.donationAmount}>{formatMoney(donationTotals.sadqa)}</AppText>
          <AppText style={styles.donationLabel}>Remaining: {formatMoney(remaining.sadqa)}</AppText>
        </TouchableOpacity>
      </View>

      <AppText style={styles.sectionTitle}>Spending by Category</AppText>
      {categoryData.length === 0 ? (
        <AppText style={styles.empty}>No expenses in this period.</AppText>
      ) : (
        <DonutChart values={categoryData.map((c) => c.total)} onPress={() => router.push({ pathname: '/spending', params: { period: mode, offset: String(offset) } })} />
      )}

      <View style={styles.budgetHeaderRow}>
        <AppText style={styles.sectionTitle}>Budget Progress</AppText>
        <TouchableOpacity onPress={() => router.push('/budgets')}>
          <AppText style={styles.manageBudgetsLink}>Manage Budgets</AppText>
        </TouchableOpacity>
      </View>

      {budgets.length === 0 ? (
        <AppText style={styles.empty}>No budgets set yet.</AppText>
      ) : (
        budgets.map((b) => {
          const cat = categoryData.find((c) => c.category_id === b.category_id);
          const spent = cat?.total ?? 0;
          const percent = Math.min((spent / b.monthly_limit) * 100, 100);
          const isOver = spent > b.monthly_limit;

          return (
            <TouchableOpacity
              key={b.category_id}
              style={styles.budgetItem}
              onPress={() => router.push({ pathname: '/budget/[categoryId]', params: { categoryId: String(b.category_id), offset: String(mode === 'month' ? offset : 0) } })}
            >
              <View style={styles.budgetItemHeader}>
                <AppText style={styles.budgetCategoryName}>{b.category_name}</AppText>
                <AppText style={[styles.budgetAmountText, isOver && styles.budgetOverText]}>
                  {formatMoney(spent)} / {formatMoney(b.monthly_limit)}
                </AppText>
              </View>
              <View style={styles.progressBarBg}>
                <View
                  style={[
                    styles.progressBarFill,
                    { width: `${percent}%`, backgroundColor: isOver ? '#dc2626' : '#16a34a' },
                  ]}
                />
              </View>
            </TouchableOpacity>
          );
        })
      )}
    </ScrollView>
  );
}

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    monthRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: 24, marginBottom: 12 },
    monthArrow: { fontSize: 18, paddingHorizontal: 8 },
    monthText: { fontSize: 15, fontWeight: '700' },
    toggleRow: {
      flexDirection: 'row',
      margin: 16,
      backgroundColor: c.surfaceAlt,
      borderRadius: 8,
      padding: 4,
    },
    toggleButton: { flex: 1, paddingVertical: 8, borderRadius: 6, alignItems: 'center' },
    toggleButtonActive: { backgroundColor: '#2563eb' },
    toggleText: { fontSize: 13, fontWeight: '600', color: c.textMuted },
    toggleTextActive: { color: '#fff' },
    mainCards: { flexDirection: 'row', paddingHorizontal: 16, gap: 12 },
    mainCard: { flex: 1, borderRadius: 10, padding: 14, alignItems: 'center' },
    mainCardLabel: { color: '#fff', fontSize: 12 },
    mainCardAmount: { color: '#fff', fontSize: 20, fontWeight: '800', marginTop: 4 },
    balanceCard: { marginHorizontal: 16, marginVertical: 12, borderRadius: 10, padding: 16, alignItems: 'center' },
    balanceLabel: { color: '#fff', fontSize: 13 },
    balanceAmount: { color: '#fff', fontSize: 26, fontWeight: '800', marginTop: 4 },
    incomeButton: {
      marginHorizontal: 16,
      backgroundColor: '#16a34a',
      borderRadius: 8,
      paddingVertical: 12,
      alignItems: 'center',
    },
    incomeButtonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
    sectionTitle: { fontSize: 16, fontWeight: '700', marginLeft: 16, marginTop: 24, marginBottom: 8 },
    donationRow: { flexDirection: 'row', paddingHorizontal: 16, gap: 12 },
    donationCard: { flex: 1, borderRadius: 10, padding: 10, alignItems: 'center' },
    donationLabel: { color: '#fff', fontSize: 11 },
    donationAmount: { color: '#fff', fontSize: 16, fontWeight: '800', marginTop: 2 },
    empty: { textAlign: 'center', color: c.textMuted, marginTop: 10, marginBottom: 20 },
    budgetHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginRight: 16,
    },
    manageBudgetsLink: { fontSize: 13, color: c.primary, fontWeight: '600' },
    budgetItem: { marginHorizontal: 16, marginBottom: 14 },
    budgetItemHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: 6,
    },
    budgetCategoryName: { fontSize: 14, fontWeight: '600' },
    budgetAmountText: { fontSize: 13, color: c.textMuted },
    budgetOverText: { color: c.danger, fontWeight: '700' },
    progressBarBg: {
      height: 8,
      backgroundColor: c.border,
      borderRadius: 4,
      overflow: 'hidden',
    },
    progressBarFill: { height: '100%', borderRadius: 4 },
    balanceCaption: { color: '#dbeafe', fontSize: 11, marginTop: 4 },
    warningBanner: {
      marginHorizontal: 16,
      marginBottom: 12,
      padding: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: c.warning,
      backgroundColor: c.surface,
    },
    warningText: { fontSize: 13, color: c.text, lineHeight: 18 },
  });