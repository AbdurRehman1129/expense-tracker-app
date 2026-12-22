/** @jest-environment node */
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () => require('../test-utils/dbState').state.current,
}));

import { giveIncome, setupFreshDb } from '../test-utils/setupDb';
import { getAvailableBalance, getBalanceSummary } from '../db/balance';
import { addExpense, deleteExpense, getAllExpenses, updateExpense } from '../db/expenses';
import { addIncome, deleteIncome, getAllIncome, updateIncome } from '../db/income';
import { addDonation, getAllDonations, updateDonation } from '../db/donations';
import { addDonationDue } from '../db/donationDues';
import { confirmRecurringDue, addRecurringExpense, getAllRecurringExpenses } from '../db/recurringExpenses';
import { isDbError } from '../db/errors';
import type { RecurringExpense } from '../types';

let ctx: Awaited<ReturnType<typeof setupFreshDb>>;
beforeEach(async () => {
  ctx = await setupFreshDb();
});

const spend = (amount: number) =>
  addExpense({ amount, category_id: ctx.categories.food, date: '2026-10-05' });
const income = (amount: number) => addIncome({ amount, date: '2026-10-01' });

describe('adding an expense', () => {
  it('is blocked with NO_INCOME when no income was ever logged, and saves nothing', async () => {
    const attempt = spend(100);
    await expect(attempt).rejects.toMatchObject({ code: 'NO_INCOME' });
    expect(await getAllExpenses()).toHaveLength(0);
  });

  it('is blocked when it is more than the available balance, with exact figures', async () => {
    await income(3000);

    const attempt = spend(4000);
    await expect(attempt).rejects.toMatchObject({ code: 'INSUFFICIENT_BALANCE' });
    await attempt.catch((e) => {
      expect(isDbError(e, 'INSUFFICIENT_BALANCE')).toBe(true);
      expect(e.details).toMatchObject({ needed: 4000, available: 3000, shortBy: 1000 });
    });
    expect(await getAllExpenses()).toHaveLength(0);
    expect(await getAvailableBalance()).toBe(3000);
  });

  it('allows spending exactly the balance, then blocks even 1 more', async () => {
    await income(3000);
    await expect(spend(3000)).resolves.toBeGreaterThan(0);
    expect(await getAvailableBalance()).toBe(0);
    await expect(spend(1)).rejects.toMatchObject({ code: 'INSUFFICIENT_BALANCE' });
  });

  it('is exact with decimals (0.1 + 0.2 of income covers 0.3)', async () => {
    await income(0.1);
    await income(0.2);
    await expect(spend(0.3)).resolves.toBeGreaterThan(0);
  });

  it('two quick taps cannot overspend: one wins, one is refused', async () => {
    await income(1000);
    const results = await Promise.allSettled([spend(600), spend(600)]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((results.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({
      code: 'INSUFFICIENT_BALANCE',
    });
    expect(await getAvailableBalance()).toBe(400);
  });
});

describe('editing an expense', () => {
  it('only the INCREASE needs balance', async () => {
    await income(1400);
    const id = await spend(1000); // 400 left

    await expect(updateExpense(id, { amount: 1500 })).rejects.toMatchObject({ code: 'INSUFFICIENT_BALANCE' });
    expect((await getAllExpenses())[0].amount).toBe(1000);

    await expect(updateExpense(id, { amount: 1400 })).resolves.toBeUndefined(); // uses the last 400
    expect(await getAvailableBalance()).toBe(0);
  });

  it('lowering the amount, or changing other fields, is always allowed', async () => {
    await income(1000);
    const id = await spend(1000); // balance now 0

    await expect(updateExpense(id, { note: 'renamed' })).resolves.toBeUndefined();
    await expect(updateExpense(id, { amount: 600 })).resolves.toBeUndefined();
    expect(await getAvailableBalance()).toBe(400);
  });
});

describe('legacy data where the balance is already negative', () => {
  beforeEach(async () => {
    await income(1000);
    // Older versions allowed this: spend more than the income.
    await ctx.db.runAsync("INSERT INTO expenses (amount, category_id, date) VALUES (1500, 1, '2026-10-02')");
  });

  it('reports the real negative balance', async () => {
    expect((await getBalanceSummary()).available).toBe(-500);
  });

  it('blocks new spending and tells the real shortfall', async () => {
    const attempt = spend(100);
    await expect(attempt).rejects.toMatchObject({ code: 'INSUFFICIENT_BALANCE' });
    await attempt.catch((e) => expect(e.details).toMatchObject({ available: 0, shortBy: 600 }));
  });

  it('still lets the user lower or delete expenses to recover', async () => {
    const [legacy] = await getAllExpenses();
    await updateExpense(legacy.id, { amount: 900 });
    expect(await getAvailableBalance()).toBe(100);
    await deleteExpense(legacy.id);
    expect(await getAvailableBalance()).toBe(1000);
  });

  it('adding enough income unlocks spending again', async () => {
    await income(1000); // balance 500
    await expect(spend(400)).resolves.toBeGreaterThan(0);
  });
});

describe('income edits and deletes', () => {
  it('cannot delete income that was already spent', async () => {
    const a = await income(1000);
    await income(500);
    await spend(1200); // balance 300

    const attempt = deleteIncome(a);
    await expect(attempt).rejects.toMatchObject({ code: 'INCOME_IN_USE' });
    await attempt.catch((e) => expect(e.details.shortBy).toBe(700));
    expect(await getAllIncome()).toHaveLength(2);
  });

  it('can delete income that is not needed, and raise income freely', async () => {
    const a = await income(1000);
    await income(500);
    await spend(200);

    await expect(updateIncome(a, { amount: 5000 })).resolves.toBeUndefined();
    await expect(deleteIncome(a)).resolves.toBeUndefined(); // 500 income still covers the 200 spent
    expect(await getAvailableBalance()).toBe(300);
  });

  it('cannot lower income below what was spent', async () => {
    const a = await income(1000);
    await spend(800);

    await expect(updateIncome(a, { amount: 700 })).rejects.toMatchObject({ code: 'INCOME_IN_USE' });
    await expect(updateIncome(a, { amount: 800 })).resolves.toBeUndefined();
    expect(await getAvailableBalance()).toBe(0);
  });

  it('editing other fields of income is always allowed', async () => {
    const a = await income(1000);
    await spend(1000);
    await expect(updateIncome(a, { source: 'Client X' })).resolves.toBeUndefined();
  });
});

describe('donations are spending too', () => {
  it('a donation needs both enough pledge AND enough balance', async () => {
    await addDonationDue({ type: 'sadqa', amount: 1000, date: '2026-10-01' });

    // no income
    await expect(addDonation({ type: 'sadqa', amount: 100, date: '2026-10-02' })).rejects.toMatchObject({
      code: 'NO_INCOME',
    });

    await income(300);
    await expect(addDonation({ type: 'sadqa', amount: 400, date: '2026-10-02' })).rejects.toMatchObject({
      code: 'INSUFFICIENT_BALANCE',
    });
    expect(await getAllDonations()).toHaveLength(0);
    expect(await getAllExpenses()).toHaveLength(0);

    await expect(addDonation({ type: 'sadqa', amount: 300, date: '2026-10-02' })).resolves.toBeGreaterThan(0);
    expect(await getAvailableBalance()).toBe(0);
  });

  it('refusing for pledge reasons is reported before balance reasons', async () => {
    await addDonationDue({ type: 'sadqa', amount: 100, date: '2026-10-01' });
    await income(10);
    await expect(addDonation({ type: 'sadqa', amount: 500, date: '2026-10-02' })).rejects.toMatchObject({
      code: 'INSUFFICIENT_DUE',
    });
  });

  it('raising a donation needs the extra balance; lowering never does', async () => {
    await addDonationDue({ type: 'sadqa', amount: 1000, date: '2026-10-01' });
    await income(500);
    const id = await addDonation({ type: 'sadqa', amount: 400, date: '2026-10-02' }); // 100 left

    await expect(updateDonation(id, { amount: 600 })).rejects.toMatchObject({ code: 'INSUFFICIENT_BALANCE' });
    await expect(updateDonation(id, { amount: 500 })).resolves.toBeUndefined();
    await expect(updateDonation(id, { amount: 100 })).resolves.toBeUndefined();
    expect(await getAvailableBalance()).toBe(400);
  });
});

describe('recurring payments', () => {
  async function makeItem(): Promise<RecurringExpense> {
    const id = await addRecurringExpense({
      amount: 100,
      category_id: ctx.categories.food,
      frequency: 'weekly',
      next_due_date: '2026-10-01',
    });
    return (await getAllRecurringExpenses()).find((r) => r.id === id)!;
  }

  it('adds every missed payment and moves the due date, all together', async () => {
    await giveIncome(ctx.db, 1000);
    const item = await makeItem();

    await confirmRecurringDue(item, ['2026-10-01', '2026-10-08', '2026-10-15']);

    expect(await getAllExpenses()).toHaveLength(3);
    expect((await getAllRecurringExpenses())[0].next_due_date).toBe('2026-10-22');
  });

  it('adds nothing and stays due if the balance cannot cover ALL of them', async () => {
    await giveIncome(ctx.db, 250); // covers two of three
    const item = await makeItem();

    await expect(confirmRecurringDue(item, ['2026-10-01', '2026-10-08', '2026-10-15'])).rejects.toMatchObject({
      code: 'INSUFFICIENT_BALANCE',
    });

    expect(await getAllExpenses()).toHaveLength(0);
    expect((await getAllRecurringExpenses())[0].next_due_date).toBe('2026-10-01'); // unchanged
  });

  it('is blocked with NO_INCOME when there is no income', async () => {
    const item = await makeItem();
    await expect(confirmRecurringDue(item, ['2026-10-01'])).rejects.toMatchObject({ code: 'NO_INCOME' });
  });
});

// keep helper referenced so the import is used by editors/linters
void giveIncome;
