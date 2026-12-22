import { useCallback, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { AppText } from '@/components/ui/AppText';
import { AppColors } from '@/constants/colors';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { BalanceSummary, getBalanceSummary } from '@/db/balance';
import { formatMoney, round2, toCents } from '@/utils/money';

type Props = {
  /** What the user has typed in the amount box. */
  amount: string;
  /** When EDITING: the entry's current amount (only an increase needs balance). */
  oldAmount?: number;
};

/**
 * Small line under an amount box: "Available: Rs 3,000", turning red when the
 * typed amount is more than the balance allows, or a warning if there is no income yet.
 */
export function AvailableBalanceHint({ amount, oldAmount = 0 }: Props) {
  const styles = useThemedStyles(makeStyles);
  const [summary, setSummary] = useState<BalanceSummary | null>(null);

  const refresh = useCallback(() => {
    getBalanceSummary()
      .then(setSummary)
      .catch(() => undefined);
  }, []);

  // Fresh numbers whenever the screen is shown...
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );
  // ...and right after a save clears the box.
  const isEmpty = amount.trim() === '';
  useEffect(() => {
    refresh();
  }, [isEmpty, refresh]);

  if (!summary) return null;

  if (toCents(summary.income) <= 0) {
    return (
      <AppText style={[styles.hint, styles.over]}>
        No income logged yet. Add income before adding expenses.
      </AppText>
    );
  }

  const limit = Math.max(0, round2(summary.available + oldAmount));
  const typed = parseFloat(amount) || 0;
  const over = toCents(typed) > toCents(limit);

  return (
    <AppText style={[styles.hint, over && styles.over]}>
      {over
        ? `Over your available balance (${formatMoney(limit)}) by ${formatMoney(round2(typed - limit))}`
        : `Available: ${formatMoney(limit)}${oldAmount > 0 ? ' (including this entry)' : ''}`}
    </AppText>
  );
}

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
    hint: { fontSize: 12, color: c.textMuted, marginTop: 4 },
    over: { color: c.danger, fontWeight: '600' },
  });
