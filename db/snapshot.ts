import type { SQLiteDatabase } from 'expo-sqlite';
import { File, Paths } from 'expo-file-system';
import { dumpTables } from './tables';

/**
 * Saves a JSON copy of all user data just before a schema migration touches an
 * existing install. A failure here must never block the app from starting.
 */
export async function writePreMigrationSnapshot(
  db: SQLiteDatabase,
  fromVersion: number,
  toVersion: number
): Promise<void> {
  try {
    const data = await dumpTables(db);
    const json = JSON.stringify({
      version: 1,
      schemaVersion: fromVersion,
      exportedAt: new Date().toISOString(),
      data,
    });
    const file = new File(Paths.document, `pre-migration-v${fromVersion}-to-v${toVersion}.json`);
    if (file.exists) file.delete();
    file.create();
    file.write(json);
  } catch (err) {
    console.error('Could not write pre-migration snapshot:', err);
  }
}
