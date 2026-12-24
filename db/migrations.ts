import type { SQLiteDatabase } from 'expo-sqlite';
import { tableExists } from './tables';

/**
 * Versioned schema migrations, tracked with SQLite's PRAGMA user_version.
 *
 * Rules for adding a migration:
 *  - append a new { version, ... } at the END, never edit an old one;
 *  - make it safe to run on a database that is half-way there (IF NOT EXISTS,
 *    ensureColumn) - old backups can be restored and re-migrated;
 *  - bump nothing else: LATEST_SCHEMA_VERSION is derived from the list.
 */

type Migration = {
  version: number;
  name: string;
  up: (db: SQLiteDatabase) => Promise<void>;
};

async function ensureColumn(
  db: SQLiteDatabase,
  table: string,
  column: string,
  definition: string
): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  if (!columns.some((c) => c.name === column)) {
    await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

// v1 = the schema every existing install already has.
async function v1Baseline(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      icon TEXT,
      is_default INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      amount REAL NOT NULL,
      category_id INTEGER,
      date TEXT NOT NULL,
      note TEXT,
      payment_method TEXT,
      source TEXT DEFAULT 'manual',
      linked_donation_id INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (category_id) REFERENCES categories(id)
    );

    CREATE TABLE IF NOT EXISTS income (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      amount REAL NOT NULL,
      source TEXT,
      date TEXT NOT NULL,
      note TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS donations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      recipient TEXT,
      amount REAL NOT NULL,
      date TEXT NOT NULL,
      note TEXT,
      linked_income_id INTEGER,
      linked_expense_id INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (linked_income_id) REFERENCES income(id),
      FOREIGN KEY (linked_expense_id) REFERENCES expenses(id)
    );

    CREATE TABLE IF NOT EXISTS donation_dues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      date TEXT NOT NULL,
      note TEXT,
      linked_income_id INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (linked_income_id) REFERENCES income(id)
    );

    CREATE TABLE IF NOT EXISTS recurring_expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      amount REAL NOT NULL,
      category_id INTEGER NOT NULL,
      frequency TEXT NOT NULL,
      payment_method TEXT,
      note TEXT,
      next_due_date TEXT NOT NULL,
      last_notified_date TEXT,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (category_id) REFERENCES categories(id)
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL,
      monthly_limit REAL NOT NULL,
      FOREIGN KEY (category_id) REFERENCES categories(id)
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);
}

// v2 = housekeeping columns, indexes, and the "To Be Donated" ledger model.
async function v2LedgerAndIndexes(db: SQLiteDatabase): Promise<void> {
  await ensureColumn(db, 'recurring_expenses', 'anchor_day', 'INTEGER');
  for (const table of ['expenses', 'income', 'donations', 'donation_dues']) {
    await ensureColumn(db, table, 'updated_at', 'TEXT');
  }

  await db.execAsync(`
    CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);
    CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category_id);
    CREATE INDEX IF NOT EXISTS idx_income_date ON income(date);
    CREATE INDEX IF NOT EXISTS idx_donations_type_date ON donations(type, date);
    CREATE INDEX IF NOT EXISTS idx_donation_dues_type ON donation_dues(type);
  `);

  // Ledger model: pledges (donation_dues) are never consumed any more.
  //   remaining(type) = SUM(donation_dues) - SUM(donations)
  // Before this, every donation DELETED/shrank pledge rows, so SUM(donation_dues)
  // was already "remaining". Adding back what was given keeps every number the
  // user sees today exactly the same:
  //   old remaining = SUM(dues_now)
  //   new remaining = (SUM(dues_now) + SUM(donations)) - SUM(donations) = same.
  await db.execAsync(`
    INSERT INTO donation_dues (type, amount, date, note)
    SELECT type, SUM(amount), MIN(date), 'Migration: previously consumed dues'
    FROM donations
    GROUP BY type
    HAVING SUM(amount) > 0;
  `);
}

// v3 = projects with an overall budget.
async function v3Projects(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      total_budget REAL NOT NULL,
      start_date TEXT,
      end_date TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      is_sadqa INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT
    );
  `);
  await ensureColumn(db, 'expenses', 'project_id', 'INTEGER REFERENCES projects(id)');
  await ensureColumn(db, 'donations', 'project_id', 'INTEGER REFERENCES projects(id)');
  await db.execAsync('CREATE INDEX IF NOT EXISTS idx_expenses_project ON expenses(project_id);');
}

export const migrations: Migration[] = [
  { version: 1, name: 'baseline schema', up: v1Baseline },
  { version: 2, name: 'ledger model, updated_at, indexes', up: v2LedgerAndIndexes },
  { version: 3, name: 'projects', up: v3Projects },
];

export const LATEST_SCHEMA_VERSION = migrations[migrations.length - 1].version;

export async function getSchemaVersion(db: SQLiteDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? 0;
}

export type SnapshotFn = (db: SQLiteDatabase, fromVersion: number, toVersion: number) => Promise<void>;

/**
 * Brings the database up to date. Each migration runs in its own transaction
 * together with the version stamp, so a failure leaves the previous version intact.
 *
 * `snapshot` (optional) is called once, before anything changes, when an
 * existing install with data is about to be migrated.
 * `targetVersion` (optional) stops early - used by tests to build an old database.
 */
export async function runMigrations(
  db: SQLiteDatabase,
  options: { snapshot?: SnapshotFn; targetVersion?: number } = {}
): Promise<void> {
  const target = options.targetVersion ?? LATEST_SCHEMA_VERSION;
  const current = await getSchemaVersion(db);
  const pending = migrations.filter((m) => m.version > current && m.version <= target);
  if (pending.length === 0) return;

  if (options.snapshot && (await tableExists(db, 'expenses'))) {
    await options.snapshot(db, current, target);
  }

  for (const migration of pending) {
    await db.withTransactionAsync(async () => {
      await migration.up(db);
      await db.execAsync(`PRAGMA user_version = ${migration.version}`);
    });
  }
}
