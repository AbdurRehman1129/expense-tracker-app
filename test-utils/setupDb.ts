import { createTestDatabase } from './nodeSqliteAdapter';
import { state } from './dbState';
import { resetDatabaseConnection } from '../db/database';
import { runMigrations } from '../db/migrations';

type Db = Parameters<typeof runMigrations>[0];

/** A brand-new in-memory database with the app's real schema and the default categories. */
export async function setupFreshDb(options: { targetVersion?: number } = {}) {
  const db = await createTestDatabase();
  state.current = db;
  resetDatabaseConnection();
  await runMigrations(db as unknown as Db, { targetVersion: options.targetVersion });

  await db.runAsync("INSERT INTO categories (name, icon, is_default) VALUES ('Food', 'fast-food', 1)");
  await db.runAsync("INSERT INTO categories (name, icon, is_default) VALUES ('Donation', 'heart', 1)");
  return { db, categories: { food: 1, donation: 2 } };
}

/** Logs income straight into the database so tests can spend (the balance guard needs income). */
export async function giveIncome(db: Awaited<ReturnType<typeof setupFreshDb>>['db'], amount = 10_000_000) {
  await db.runAsync("INSERT INTO income (amount, source, date) VALUES (?, 'test income', '2026-01-01')", [amount]);
}
