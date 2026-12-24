import type { SQLiteDatabase } from 'expo-sqlite';
import { getDatabase, runInTransaction } from './database';
import { assertCanSpend } from './balance';
import { Expense } from '../types';
import { todayString } from '../utils/date';

export async function getAllExpenses(): Promise<Expense[]> {
  const db = await getDatabase();
  return db.getAllAsync<Expense>('SELECT * FROM expenses ORDER BY date DESC');
}

export async function getExpenseById(id: number): Promise<Expense | null> {
  const db = await getDatabase();
  return db.getFirstAsync<Expense>('SELECT * FROM expenses WHERE id = ?', [id]);
}

export type NewExpense = {
  amount: number;
  category_id: number;
  date: string;
  note?: string;
  payment_method?: string;
  source?: 'manual' | 'donation';
  linked_donation_id?: number;
  project_id?: number | null;
};

/**
 * Inserts the row with NO balance check and NO transaction. Only for code that
 * already checked the balance inside its own transaction (donations, recurring).
 */
export async function insertExpenseRow(db: SQLiteDatabase, expense: NewExpense): Promise<number> {
  const result = await db.runAsync(
    `INSERT INTO expenses (amount, category_id, date, note, payment_method, source, linked_donation_id, project_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      expense.amount,
      expense.category_id,
      expense.date,
      expense.note ?? null,
      expense.payment_method ?? null,
      expense.source ?? 'manual',
      expense.linked_donation_id ?? null,
      expense.project_id ?? null,
    ]
  );
  return result.lastInsertRowId;
}

/**
 * Adds an expense, but only if your balance covers it.
 * Throws DbError('NO_INCOME') or DbError('INSUFFICIENT_BALANCE') and saves nothing otherwise.
 */
export async function addExpense(expense: NewExpense): Promise<number> {
  return runInTransaction(async () => {
    await assertCanSpend(expense.amount);
    const db = await getDatabase();
    return insertExpenseRow(db, expense);
  });
}

/**
 * Updates only the fields you pass, with NO balance check and NO transaction.
 * (The old version wrote NULL into every field you did not pass.)
 */
export async function updateExpenseRow(
  db: SQLiteDatabase,
  id: number,
  updates: Partial<Expense>
): Promise<void> {
  const existing = await db.getFirstAsync<Expense>('SELECT * FROM expenses WHERE id = ?', [id]);
  if (!existing) return;

  const pick = <K extends keyof Expense>(key: K): Expense[K] =>
    (updates[key] !== undefined ? updates[key] : existing[key]) as Expense[K];

  await db.runAsync(
    `UPDATE expenses
     SET amount = ?, category_id = ?, date = ?, note = ?, payment_method = ?, updated_at = ?
     WHERE id = ?`,
    [
      pick('amount'),
      pick('category_id'),
      pick('date'),
      pick('note'),
      pick('payment_method'),
      new Date().toISOString(),
      id,
    ]
  );
}

/**
 * Edits an expense. Raising the amount is checked against your balance
 * (only the increase counts); lowering it is always allowed.
 */
export async function updateExpense(id: number, updates: Partial<Expense>): Promise<void> {
  await runInTransaction(async () => {
    const db = await getDatabase();
    const existing = await db.getFirstAsync<Expense>('SELECT * FROM expenses WHERE id = ?', [id]);
    if (!existing) return;

    if (updates.amount !== undefined) await assertCanSpend(updates.amount, existing.amount);
    await updateExpenseRow(db, id, updates);
  });
}

/** Deletes an expense; if it belongs to a donation, that donation goes with it (all-or-nothing). */
export async function deleteExpense(id: number): Promise<void> {
  await runInTransaction(async () => {
    const db = await getDatabase();
    const expense = await db.getFirstAsync<{ linked_donation_id: number | null }>(
      'SELECT linked_donation_id FROM expenses WHERE id = ?',
      [id]
    );
    // The donation points at this expense, so remove the donation first.
    if (expense?.linked_donation_id) {
      await db.runAsync('DELETE FROM donations WHERE id = ?', [expense.linked_donation_id]);
    }
    await db.runAsync('DELETE FROM expenses WHERE id = ?', [id]);
  });
}

export type ExpensePageOptions = {
  limit?: number;
  offset?: number;
  categoryId?: number;
  /** Inclusive range, both required to apply. */
  start?: string;
  end?: string;
  /** Matches the note or payment method. */
  search?: string;
};

/** A page of expenses (newest first) for long lists. */
export async function getExpensesPage(options: ExpensePageOptions = {}): Promise<Expense[]> {
  const db = await getDatabase();
  const where: string[] = [];
  const params: (string | number)[] = [];

  if (options.categoryId !== undefined) {
    where.push('category_id = ?');
    params.push(options.categoryId);
  }
  if (options.start && options.end) {
    where.push('date BETWEEN ? AND ?');
    params.push(options.start, options.end);
  }
  const search = options.search?.trim();
  if (search) {
    where.push('(note LIKE ? OR payment_method LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }

  const sql =
    `SELECT * FROM expenses${where.length ? ' WHERE ' + where.join(' AND ') : ''} ` +
    'ORDER BY date DESC, id DESC LIMIT ? OFFSET ?';
  params.push(options.limit ?? 50, options.offset ?? 0);
  return db.getAllAsync<Expense>(sql, params);
}

/** Whether at least one expense has already been logged today (any category, manual or donation). */
export async function hasExpenseLoggedToday(): Promise<boolean> {
  const db = await getDatabase();
  const result = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM expenses WHERE date = ?',
    [todayString()]
  );
  return (result?.count ?? 0) > 0;
}

export async function getTotalExpenses(startDate?: string, endDate?: string): Promise<number> {
  const db = await getDatabase();
  let query = 'SELECT COALESCE(SUM(amount), 0) as total FROM expenses';
  const params: string[] = [];

  if (startDate && endDate) {
    query += ' WHERE date BETWEEN ? AND ?';
    params.push(startDate, endDate);
  }

  const result = await db.getFirstAsync<{ total: number }>(query, params);
  return result?.total ?? 0;
}

export async function getExpensesByCategory(
  startDate?: string,
  endDate?: string
): Promise<{ category_id: number; category_name: string; total: number }[]> {
  const db = await getDatabase();
  let query = `
    SELECT e.category_id, c.name as category_name, SUM(e.amount) as total
    FROM expenses e
    JOIN categories c ON e.category_id = c.id
  `;
  const params: string[] = [];

  if (startDate && endDate) {
    query += ' WHERE e.date BETWEEN ? AND ?';
    params.push(startDate, endDate);
  }

  query += ' GROUP BY e.category_id ORDER BY total DESC';

  return db.getAllAsync<{ category_id: number; category_name: string; total: number }>(
    query,
    params
  );
}

/**
 * Total expenses grouped by month (YYYY-MM), for the last `months` months
 * including the current one. Months with no expenses are still included with total 0.
 */
export async function getMonthlyExpenseTrend(
  months: number
): Promise<{ month: string; total: number }[]> {
  const db = await getDatabase();
  const now = new Date();
  const buckets: { month: string; total: number }[] = [];

  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    buckets.push({ month: key, total: 0 });
  }

  const earliest = buckets[0].month;
  const rows = await db.getAllAsync<{ month: string; total: number }>(
    `SELECT strftime('%Y-%m', date) as month, SUM(amount) as total
     FROM expenses
     WHERE strftime('%Y-%m', date) >= ?
     GROUP BY month`,
    [earliest]
  );

  const rowMap = new Map(rows.map((r) => [r.month, r.total]));
  return buckets.map((b) => ({ month: b.month, total: rowMap.get(b.month) ?? 0 }));
}

/** Full expense rows with category name, for CSV/PDF export. */
export async function getExpenseRowsForExport(
  startDate?: string,
  endDate?: string
): Promise<
  { date: string; category_name: string; amount: number; payment_method: string | null; note: string | null; source: string }[]
> {
  const db = await getDatabase();
  let query = `
    SELECT e.date, c.name as category_name, e.amount, e.payment_method, e.note, e.source
    FROM expenses e
    JOIN categories c ON e.category_id = c.id
  `;
  const params: string[] = [];

  if (startDate && endDate) {
    query += ' WHERE e.date BETWEEN ? AND ?';
    params.push(startDate, endDate);
  }

  query += ' ORDER BY e.date DESC';

  return db.getAllAsync(query, params);
}