/**
 * A tiny stand-in for expo-sqlite's SQLiteDatabase, backed by Node's built-in
 * SQLite (node:sqlite, Node 22.13+). It lets the tests run the app's real
 * database code - migrations, transactions, queries - against a real SQLite
 * engine, with nothing extra to install.
 *
 * node:sqlite is fetched with process.getBuiltinModule because Jest's module
 * resolver does not know about it.
 */
type Param = string | number | null;

interface NodeStatement {
  all(...params: Param[]): Record<string, unknown>[];
  get(...params: Param[]): Record<string, unknown> | undefined;
  run(...params: Param[]): { changes: number | bigint; lastInsertRowid: number | bigint };
}
interface NodeDatabase {
  exec(sql: string): void;
  prepare(sql: string): NodeStatement;
}

const sqlite = (
  process as unknown as {
    getBuiltinModule(id: string): { DatabaseSync: new (path: string) => NodeDatabase };
  }
).getBuiltinModule('node:sqlite');

export async function createTestDatabase() {
  const nodeDb = new sqlite.DatabaseSync(':memory:');

  return {
    async execAsync(sql: string) {
      nodeDb.exec(sql);
    },
    async runAsync(sql: string, params: Param[] = []) {
      const r = nodeDb.prepare(sql).run(...params);
      return { lastInsertRowId: Number(r.lastInsertRowid), changes: Number(r.changes) };
    },
    async getAllAsync<T>(sql: string, params: Param[] = []): Promise<T[]> {
      return nodeDb.prepare(sql).all(...params).map((row) => ({ ...row })) as T[];
    },
    async getFirstAsync<T>(sql: string, params: Param[] = []): Promise<T | null> {
      const row = nodeDb.prepare(sql).get(...params);
      return row ? ({ ...row } as T) : null;
    },
    async withTransactionAsync(task: () => Promise<void>) {
      nodeDb.exec('BEGIN');
      try {
        await task();
        nodeDb.exec('COMMIT');
      } catch (err) {
        nodeDb.exec('ROLLBACK');
        throw err;
      }
    },
  };
}

export type TestDb = Awaited<ReturnType<typeof createTestDatabase>>;
