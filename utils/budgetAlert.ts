import { getAllBudgetsWithCategory } from '@/db/budgets';
import { getExpensesByCategory } from '@/db/expenses';
import { getMonthRange } from './date';
import { sendBudgetExceededNotification } from './notifications';

async function overBudget() {
  const { start, end } = getMonthRange();
  const [budgets, spending] = await Promise.all([getAllBudgetsWithCategory(), getExpensesByCategory(start, end)]);
  return budgets
    .map((b) => ({ ...b, spent: spending.find((s) => s.category_id === b.category_id)?.total ?? 0 }))
    .filter((b) => b.spent > b.monthly_limit);
}

/** Runs a save, then alerts for budgets that it pushed over this month's limit. */
export async function withBudgetAlert<T>(save: () => Promise<T>): Promise<T> {
  // An alert problem must never block or fail the save itself.
  const before = await overBudget().catch(() => null);
  const result = await save();
  if (before) {
    try {
      for (const b of await overBudget()) {
        if (!before.some((x) => x.category_id === b.category_id)) {
          await sendBudgetExceededNotification(b.category_name, b.spent, b.monthly_limit);
        }
      }
    } catch (error) {
      console.error('Budget alert failed:', error);
    }
  }
  return result;
}
