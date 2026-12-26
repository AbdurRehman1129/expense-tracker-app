import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ReportButtons } from '@/components/ReportButtons';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/contexts/ThemeContext';
import { getDonationTotals, getDonationsPage } from '@/db/donations';
import { getAllDonationDues, getPledgedTotal, getRemaining, isMigrationDue } from '@/db/donationDues';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Donation, DonationDue } from '@/types';
import { getMonthRange, getYearRange } from '@/utils/date';
import { formatMoney } from '@/utils/money';
import { openDonationEditor, openDueEditor } from '@/utils/navigation';

type Period = 'month' | 'year' | 'all';

export default function DonationTypeScreen() {
  const params = useLocalSearchParams<{ type: string }>();
  const type = params.type === 'zakat' ? 'zakat' : 'sadqa';
  const { colors } = useTheme();
  const [summary, setSummary] = useState({ pledged: 0, given: 0, remaining: 0 });
  const [rows, setRows] = useState<Donation[]>([]);

  const [dues, setDues] = useState<DonationDue[]>([]);
  const [tab, setTab] = useState<'given' | 'pledged'>('given');
  const [period, setPeriod] = useState<Period>('all');
  const range = period === 'month' ? getMonthRange() : period === 'year' ? getYearRange() : null;

  useFocusEffect(
    useCallback(() => {
      Promise.all([getPledgedTotal(type), getDonationTotals(type), getRemaining(type), getDonationsPage({ type, limit: -1 }), getAllDonationDues()])
        .then(([pledged, given, remaining, list, allDues]) => {
          setDues(allDues.filter((d) => d.type === type));
          setSummary({ pledged, given, remaining });
          setRows(list);
        })
        .catch(console.error);
    }, [type])
  );

  return (
    <>
      <Stack.Screen options={{ title: type === 'zakat' ? 'Zakat' : 'Sadqa' }} />
      <View style={styles.summary}>
        {([['Pledged', summary.pledged], ['Given', summary.given], ['Remaining', summary.remaining]] as const).map(([label, value]) => (
          <View key={label} style={[styles.box, { backgroundColor: colors.surfaceAlt }]}>
            <AppText style={{ fontSize: 12, color: colors.textMuted }}>{label}</AppText>
            <AppText numberOfLines={1} adjustsFontSizeToFit style={styles.value}>{formatMoney(value)}</AppText>
          </View>
        ))}
      </View>
      <View style={styles.filters}>
        <SegmentedControl<'given' | 'pledged'>
          options={[{ label: 'Given', value: 'given' }, { label: 'Pledged', value: 'pledged' }]}
          value={tab}
          onChange={setTab}
        />
        <SegmentedControl<Period>
          options={[{ label: 'This month', value: 'month' }, { label: 'This year', value: 'year' }, { label: 'All time', value: 'all' }]}
          value={period}
          onChange={setPeriod}
        />
      </View>
      <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
        <ReportButtons
          report={{
            title: `${type === 'zakat' ? 'Zakat' : 'Sadqa'} ${tab}`,
            subtitle: period === 'all' ? 'All time' : period === 'month' ? 'This month' : 'This year',
            summary: [['Pledged (all time)', summary.pledged], ['Given (all time)', summary.given], ['Remaining', summary.remaining]],
            headers: ['Date', tab === 'given' ? 'Recipient' : 'Note', 'Amount'],
            rows: (tab === 'given' ? rows : dues)
              .filter((r) => !range || (r.date >= range.start && r.date <= range.end))
              .map((r) => [r.date, (tab === 'given' ? (r as Donation).recipient : r.note) ?? '', r.amount]),
          }}
        />
      </View>
      <FlatList
        data={(tab === 'given' ? rows : dues).filter((r) => !range || (r.date >= range.start && r.date <= range.end))}
        keyExtractor={(r) => `${tab}-${r.id}`}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[styles.row, { borderBottomColor: colors.border }]}
            disabled={tab === 'pledged' && isMigrationDue(item as DonationDue)}
            onPress={() => (tab === 'given' ? openDonationEditor(item.id) : openDueEditor(item.id))}
          >
            <View style={{ flex: 1 }}>
              <AppText style={styles.value}>
                {tab === 'given' ? (item as Donation).recipient || 'Donation' : item.note || 'Pledge'}
              </AppText>
              <AppText style={{ fontSize: 12, color: colors.textMuted }}>{item.date}</AppText>
            </View>
            <AppText style={styles.value}>{formatMoney(item.amount)}</AppText>
          </TouchableOpacity>
        )}
        ListEmptyComponent={<AppText style={{ textAlign: 'center', marginTop: 32 }}>Nothing in this period.</AppText>}
      />
    </>
  );
}

const styles = StyleSheet.create({
  filters: { paddingHorizontal: 16, gap: 8 },
  summary: { flexDirection: 'row', gap: 12, padding: 16 },
  box: { flex: 1, borderRadius: 10, padding: 10, alignItems: 'center' },
  value: { fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', padding: 14, borderBottomWidth: 1 },
});
