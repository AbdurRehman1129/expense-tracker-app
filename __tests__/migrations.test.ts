/** @jest-environment node */
import { createTestDatabase, TestDb } from '../test-utils/nodeSqliteAdapter';
import { LATEST_SCHEMA_VERSION, getSchemaVersion, runMigrations } from '../db/migrations';

type Db = Parameters<typeof runMigrations>[0];
const asDb = (db: TestDb) => db as unknown as Db;

async function columnsOf(db: TestDb, table: string) {
  return (await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`)).map((c) => c.name);
}
async function remainingByType(db: TestDb, type: string) {
  const row = await db.getFirstAsync<{ r: number }>(
    `SELECT (SELECT COALESCE(SUM(amount),0) FROM donation_dues WHERE type = ?) -
            (SELECT COALESCE(SUM(amount),0) FROM donations WHERE type = ?) AS r`,
    [type, type]
  );
  return row!.r;
}

describe('migrations', () => {
  it('builds the full schema on a fresh install', async () => {
    const db = await createTestDatabase();
    await runMigrations(asDb(db));

    expect(await getSchemaVersion(asDb(db))).toBe(LATEST_SCHEMA_VERSION);
    expect(await columnsOf(db, 'recurring_expenses')).toContain('anchor_day');
    for (const t of ['expenses', 'income', 'donations', 'donation_dues']) {
      expect(await columnsOf(db, t)).toContain('updated_at');
    }
  });

  it('is safe to run twice (no duplicate adjustment rows)', async () => {
    const db = await createTestDatabase();
    await runMigrations(asDb(db), { targetVersion: 1 });
    await db.runAsync("INSERT INTO donations (type, amount, date) VALUES ('sadqa', 600, '2026-10-01')");
    await runMigrations(asDb(db));
    await runMigrations(asDb(db));

    const rows = await db.getAllAsync('SELECT * FROM donation_dues');
    expect(rows).toHaveLength(1);
  });

  it('keeps "To Be Donated" exactly the same when upgrading from the old consumed-dues model', async () => {
    const db = await createTestDatabase();
    await runMigrations(asDb(db), { targetVersion: 1 }); // the schema build 5 has

    // Old model: pledges were consumed as you gave, so SUM(donation_dues) WAS the remaining amount.
    await db.runAsync("INSERT INTO donation_dues (type, amount, date) VALUES ('sadqa', 400, '2026-10-01')");
    await db.runAsync("INSERT INTO donations (type, amount, date) VALUES ('sadqa', 600, '2026-10-02')");
    await db.runAsync("INSERT INTO donations (type, amount, date) VALUES ('zakat', 100, '2026-10-03')");
    // zakat has no pledge rows left: everything pledged was already given.

    await runMigrations(asDb(db));

    expect(await remainingByType(db, 'sadqa')).toBe(400); // unchanged
    expect(await remainingByType(db, 'zakat')).toBe(0);   // unchanged
  });

  it('never produces a negative remaining for legacy over-donated data', async () => {
    const db = await createTestDatabase();
    await runMigrations(asDb(db), { targetVersion: 1 });
    // Donated 2000 although only 250 was ever pledged (the old validation bug): pledges are all consumed.
    await db.runAsync("INSERT INTO donations (type, amount, date) VALUES ('zakat', 2000, '2026-10-03')");

    await runMigrations(asDb(db));
    expect(await remainingByType(db, 'zakat')).toBe(0);
  });

  it('takes a safety snapshot for an existing install, but not for a fresh one', async () => {
    const snapshot = jest.fn(async () => undefined);

    const fresh = await createTestDatabase();
    await runMigrations(asDb(fresh), { snapshot });
    expect(snapshot).not.toHaveBeenCalled();

    const existing = await createTestDatabase();
    await runMigrations(asDb(existing), { targetVersion: 1 });
    await runMigrations(asDb(existing), { snapshot });
    expect(snapshot).toHaveBeenCalledTimes(1);
    expect(snapshot).toHaveBeenCalledWith(expect.anything(), 1, LATEST_SCHEMA_VERSION);
  });

  it('rolls back completely if a migration fails half-way', async () => {
    const db = await createTestDatabase();
    await runMigrations(asDb(db), { targetVersion: 1 });
    await db.execAsync('DROP TABLE donations'); // makes the v2 data step fail AFTER columns were added

    await expect(runMigrations(asDb(db))).rejects.toBeTruthy();

    expect(await getSchemaVersion(asDb(db))).toBe(1);
    expect(await columnsOf(db, 'expenses')).not.toContain('updated_at');
  });
});
