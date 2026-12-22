/** @jest-environment node */
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () => require('../test-utils/dbState').state.current,
}));

import { giveIncome, setupFreshDb } from '../test-utils/setupDb';
import { exportAllData, importAllData } from '../db/backup';
import { LATEST_SCHEMA_VERSION, getSchemaVersion } from '../db/migrations';
import { addDonation, getAllDonations } from '../db/donations';
import { addDonationDue, getRemaining } from '../db/donationDues';
import { addExpense, getAllExpenses } from '../db/expenses';

type Db = Parameters<typeof getSchemaVersion>[0];

let ctx: Awaited<ReturnType<typeof setupFreshDb>>;
beforeEach(async () => {
  ctx = await setupFreshDb();
  await giveIncome(ctx.db);
});

describe('export', () => {
  it('records the schema version and every table', async () => {
    const backup = JSON.parse(await exportAllData());
    expect(backup.schemaVersion).toBe(LATEST_SCHEMA_VERSION);
    expect(Object.keys(backup.data)).toEqual(
      expect.arrayContaining(['categories', 'expenses', 'income', 'donations', 'donation_dues', 'settings'])
    );
  });
});

describe('round trip', () => {
  it('restores exactly what was backed up, discarding later changes', async () => {
    await addDonationDue({ type: 'sadqa', amount: 1000, date: '2026-10-01' });
    await addDonation({ type: 'sadqa', amount: 600, date: '2026-10-05' });
    const backup = await exportAllData();

    await addExpense({ amount: 99, category_id: ctx.categories.food, date: '2026-10-06' }); // after the backup
    expect(await getAllExpenses()).toHaveLength(2);

    await importAllData(backup);

    expect(await getAllExpenses()).toHaveLength(1);
    expect(await getAllDonations()).toHaveLength(1);
    expect(await getRemaining('sadqa')).toBe(400);
  });
});

describe('restoring a backup made by the OLD app (before schema versions)', () => {
  // Old model: pledges were consumed, so donation_dues held only what was LEFT to give.
  const oldBackup = JSON.stringify({
    version: 1,
    exportedAt: '2026-10-10T00:00:00.000Z',
    data: {
      categories: [
        { id: 1, name: 'Food', icon: 'fast-food', is_default: 1 },
        { id: 2, name: 'Donation', icon: 'heart', is_default: 1 },
      ],
      expenses: [
        { id: 1, amount: 600, category_id: 2, date: '2026-10-02', note: 'sadqa donation', payment_method: null, source: 'donation', linked_donation_id: 1 },
      ],
      income: [],
      donations: [
        { id: 1, type: 'sadqa', recipient: null, amount: 600, date: '2026-10-02', note: null, linked_income_id: null, linked_expense_id: 1 },
      ],
      donation_dues: [{ id: 1, type: 'sadqa', amount: 400, date: '2026-10-01', note: null, linked_income_id: null }],
      recurring_expenses: [],
      budgets: [],
      settings: [{ key: 'reminder_time', value: '21:00' }],
    },
  });

  it('keeps "To Be Donated" the same instead of double counting', async () => {
    await importAllData(oldBackup);

    expect(await getRemaining('sadqa')).toBe(400);
    expect(await getAllDonations()).toHaveLength(1);
    expect(await getSchemaVersion(ctx.db as unknown as Db)).toBe(LATEST_SCHEMA_VERSION);
  });

  it('does not convert the same backup twice', async () => {
    await importAllData(oldBackup);
    const once = await ctx.db.getAllAsync('SELECT * FROM donation_dues');
    await importAllData(oldBackup);
    const twice = await ctx.db.getAllAsync('SELECT * FROM donation_dues');
    expect(twice).toHaveLength(once.length);
  });
});

describe('bad backups', () => {
  it('refuses a backup from a newer app version and leaves data untouched', async () => {
    await addExpense({ amount: 5, category_id: ctx.categories.food, date: '2026-10-05' });
    const tooNew = JSON.stringify({ version: 1, schemaVersion: LATEST_SCHEMA_VERSION + 1, data: {} });

    await expect(importAllData(tooNew)).rejects.toMatchObject({ code: 'BACKUP_TOO_NEW' });
    expect(await getAllExpenses()).toHaveLength(1);
  });

  it('refuses something that is not a backup', async () => {
    await expect(importAllData('{}')).rejects.toMatchObject({ code: 'INVALID_BACKUP' });
    await expect(importAllData('{"data": 5}')).rejects.toMatchObject({ code: 'INVALID_BACKUP' });
  });

  it('a corrupt row rolls the whole restore back', async () => {
    await addExpense({ amount: 5, category_id: ctx.categories.food, date: '2026-10-05' });
    const broken = JSON.stringify({
      version: 1,
      schemaVersion: LATEST_SCHEMA_VERSION,
      data: { categories: [{ id: 1, name: 'Food' }], expenses: [{ id: 1, no_such_column: 1 }] },
    });

    await expect(importAllData(broken)).rejects.toBeTruthy();
    expect(await getAllExpenses()).toHaveLength(1); // original data still there
  });
});
