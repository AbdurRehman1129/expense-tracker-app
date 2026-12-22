import { getDatabase } from './database';
import { DbError } from './errors';
import { round2, toCents } from '../utils/money';

/**
 * AVAILABLE BALANCE = all income ever logged - all expenses ever logged
 * (expenses include donations and recurring payments).
 * The rules below keep it from ever going below zero.
 */

export type BalanceSummary = { income: number; expenses: number; available: number };

export async function getBalanceSummary(): Promise<BalanceSummary> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ income: number; expenses: number }>(
    `SELECT (SELECT COALESCE(SUM(amount), 0) FROM income)   AS income,
            (SELECT COALESCE(SUM(amount), 0) FROM expenses) AS expenses`
  );
  const income = round2(row?.income ?? 0);
  const expenses = round2(row?.expenses ?? 0);
  return { income, expenses, available: round2(income - expenses) };
}

export async function getAvailableBalance(): Promise<number> {
  return (await getBalanceSummary()).available;
}

/**
 * Throws if spending `amount` is not allowed.
 * `alreadySpent` is the old amount when EDITING an expense: only the increase is checked.
 *
 * Call this inside the same transaction as the write (runInTransaction), so
 * two quick saves can never overspend together.
 *
 *  - NO_INCOME           : no income has been logged at all
 *  - INSUFFICIENT_BALANCE: more than the available balance
 */
export async function assertCanSpend(amount: number, alreadySpent = 0): Promise<void> {
  const needed = round2(amount - alreadySpent);
  if (toCents(needed) <= 0) return; // not spending anything extra (e.g. lowering an amount)

  const { income, available } = await getBalanceSummary();
  const shown = Math.max(0, available); // never show a negative balance

  if (toCents(income) <= 0) {
    throw new DbError('NO_INCOME', 'Add income before adding expenses.', {
      needed,
      available: 0,
      shortBy: needed,
    });
  }
  if (toCents(needed) > toCents(available)) {
    throw new DbError('INSUFFICIENT_BALANCE', 'Your balance is too low for this.', {
      needed,
      available: shown,
      shortBy: round2(needed - available),
    });
  }
}

/**
 * Throws INCOME_IN_USE if lowering income from `oldAmount` to `newAmount`
 * (use 0 for a delete) would push the balance below zero.
 */
export async function assertCanReduceIncome(newAmount: number, oldAmount: number): Promise<void> {
  const reduction = round2(oldAmount - newAmount);
  if (toCents(reduction) <= 0) return; // income is not going down

  const { available } = await getBalanceSummary();
  const after = round2(available - reduction);
  if (toCents(after) < 0) {
    throw new DbError(
      'INCOME_IN_USE',
      'Part of this income has already been spent.',
      { shortBy: round2(-after), available: Math.max(0, available) }
    );
  }
}
