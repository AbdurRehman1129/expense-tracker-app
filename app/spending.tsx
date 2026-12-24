import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { DonutChart, sliceColor } from '@/components/charts/DonutChart';
import { AppText } from '@/components/ui/AppText';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useTheme } from '@/contexts/ThemeContext';
import { getExpensesByCategory } from '@/db/expenses';
import { monthRange } from '@/utils/date';
import { formatMoney } from '@/utils/money';

type Period = 'month' | 'year' | 'all';
type Row = { category_id: number; category_name: string; total: number };

export default function SpendingScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ period?: string; offset?: string }>();
  const [period, setPeriod] = useState<Period>(params.period === 'all' ? 'all' : 'month');
  const [offset, setOffset] = useState(Number(params.offset) || 0);
  const [rows, setRows] = useState<Row[]>([]);

  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const range =
    period === 'month' ? monthRange(month.getFullYear(), month.getMonth())
    : period === 'year' ? { start: `${now.getFullYear()}-01-01`, end: `${now.getFullYear()}-12-31` }
    : { start: '', end: '' };
  const { start, end } = range;

  useFocusEffect(
    useCallback(() => {
      getExpensesByCategory(start, end).then(setRows).catch(console.error);
    }, [start, end])
  );

  const total = rows.reduce((sum, r) => sum + r.total, 0);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <SegmentedControl<Period>
        options={[{ label: 'Month', value: 'month' }, { label: 'This year', value: 'year' }, { label: 'All time', value: 'all' }]}
        value={period}
        onChange={setPeriod}
      />
      {period === 'month' && (
        <View style={styles.nav}>
          <TouchableOpacity onPress={() => setOffset(offset - 1)} hitSlop={12}>
            <AppText style={styles.arrow}>◀</AppText>
          </TouchableOpacity>
          <AppText style={styles.month}>{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</AppText>
          <TouchableOpacity onPress={() => setOffset(offset + 1)} hitSlop={12}>
            <AppText style={styles.arrow}>▶</AppText>
          </TouchableOpacity>
        </View>
      )}
      {rows.length === 0 ? (
        <AppText style={[styles.empty, { color: colors.textMuted }]}>No expenses in this period.</AppText>
      ) : (
        <>
          <DonutChart values={rows.map((r) => r.total)} />
          {rows.map((r, i) => (
            <TouchableOpacity
              key={r.category_id}
              style={[styles.row, { borderBottomColor: colors.border }]}
              onPress={() =>
                router.push({ pathname: '/category/[id]', params: { id: String(r.category_id), name: r.category_name, start, end } })
              }
            >
              <View style={styles.line}>
                <View style={[styles.dot, { backgroundColor: sliceColor(i) }]} />
                <AppText style={styles.name}>{r.category_name}</AppText>
                <AppText style={styles.amount}>{formatMoney(r.total)}</AppText>
                <AppText style={[styles.percent, { color: colors.textMuted }]}>{Math.round((r.total / total) * 100)}%</AppText>
              </View>
              <View style={[styles.bar, { width: `${(r.total / total) * 100}%`, backgroundColor: sliceColor(i) }]} />
            </TouchableOpacity>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40 },
  nav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 },
  arrow: { fontSize: 18, paddingHorizontal: 12 },
  month: { fontSize: 16, fontWeight: '700' },
  empty: { textAlign: 'center', marginTop: 32 },
  row: { paddingVertical: 10, borderBottomWidth: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  name: { flex: 1, fontWeight: '600' },
  amount: { fontWeight: '700' },
  percent: { width: 40, textAlign: 'right', fontSize: 12 },
  bar: { height: 3, borderRadius: 2, marginTop: 6 },
});
