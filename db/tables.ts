import type { SQLiteDatabase } from 'expo-sqlite';

/** Every user-data table, in dependency order (parents first). */
export const TABLES = [
  'categories',
  'projects',
  'expenses',
  'income',
  'donations',
  'donation_dues',
  'recurring_expenses',
  'budgets',
  'settings',
] as const;

export async function tableExists(db: SQLiteDatabase, name: string): Promise<boolean> {
  const row = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = ?",
    [name]
  );
  return (row?.n ?? 0) > 0;
}

/** All rows of every table (tables that don't exist yet are skipped). */
export async function dumpTables(db: SQLiteDatabase): Promise<Record<string, unknown[]>> {
  const data: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    if (await tableExists(db, table)) {
      data[table] = await db.getAllAsync(`SELECT * FROM ${table}`);
    }
  }
  return data;
}
