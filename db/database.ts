import * as SQLite from 'expo-sqlite';

let db: SQLite.SQLiteDatabase | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!db) {
    db = await SQLite.openDatabaseAsync('expense_tracker.db');
  }
  return db;
}

/** Forgets the cached connection (used by tests). */
export function resetDatabaseConnection(): void {
  db = null;
}

// Transactions run one at a time. SQLite cannot start a transaction inside
// another one, so two quick taps on "Save" must queue instead of colliding.
let transactionQueue: Promise<unknown> = Promise.resolve();

/**
 * Runs `task` inside ONE all-or-nothing transaction: if anything throws, every
 * change made by the task is rolled back.
 * Do not call runInTransaction from inside `task` (no nesting).
 */
export function runInTransaction<T>(task: () => Promise<T>): Promise<T> {
  const run = async (): Promise<T> => {
    const database = await getDatabase();
    let result!: T;
    await database.withTransactionAsync(async () => {
      result = await task();
    });
    return result;
  };
  const next = transactionQueue.then(run, run);
  transactionQueue = next.catch(() => undefined);
  return next;
}
