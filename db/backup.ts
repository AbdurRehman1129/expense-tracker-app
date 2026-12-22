import { getDatabase, runInTransaction } from './database';
import { TABLES } from './tables';
import { LATEST_SCHEMA_VERSION, getSchemaVersion, runMigrations } from './migrations';
import { DbError } from './errors';

export async function exportAllData(): Promise<string> {
  const db = await getDatabase();
  const data: Record<string, unknown[]> = {};

  for (const table of TABLES) {
    data[table] = await db.getAllAsync(`SELECT * FROM ${table}`);
  }

  return JSON.stringify({
    version: 1, // backup file format
    schemaVersion: await getSchemaVersion(db), // database layout the rows belong to
    exportedAt: new Date().toISOString(),
    data,
  });
}

export async function importAllData(jsonString: string): Promise<void> {
  const parsed = JSON.parse(jsonString);
  if (!parsed || typeof parsed !== 'object' || typeof parsed.data !== 'object' || !parsed.data) {
    throw new DbError('INVALID_BACKUP', 'This is not a valid backup file.');
  }

  // Backups made before schema versions existed are version 1.
  const backupSchemaVersion: number =
    typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : 1;
  if (backupSchemaVersion > LATEST_SCHEMA_VERSION) {
    throw new DbError(
      'BACKUP_TOO_NEW',
      'This backup was made by a newer version of the app. Please update the app first.'
    );
  }

  const data = parsed.data as Record<string, Record<string, unknown>[]>;

  await runInTransaction(async () => {
    const db = await getDatabase();

    // Delete in reverse-dependency order, insert in forward-dependency order
    const deleteOrder = [...TABLES].reverse();
    for (const table of deleteOrder) {
      await db.runAsync(`DELETE FROM ${table}`);
    }

    for (const table of TABLES) {
      const rows = data[table] ?? [];
      for (const row of rows) {
        const columns = Object.keys(row);
        const placeholders = columns.map(() => '?').join(', ');
        const values = columns.map((c) => row[c]);
        await db.runAsync(
          `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`,
          values as (string | number | null)[]
        );
      }
    }
  });

  // The rows now follow the BACKUP's layout. Stamp that version and let the
  // normal migrations bring them up to date (e.g. old "consumed dues" backups).
  const db = await getDatabase();
  await db.execAsync(`PRAGMA user_version = ${backupSchemaVersion}`);
  await runMigrations(db);
}
