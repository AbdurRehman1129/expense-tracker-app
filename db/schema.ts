import { getDatabase } from './database';
import { runMigrations } from './migrations';
import { writePreMigrationSnapshot } from './snapshot';

export async function initDatabase() {
  const db = await getDatabase();

  await db.execAsync('PRAGMA journal_mode = WAL;');

  // Creates tables on a fresh install and upgrades existing ones (see db/migrations.ts).
  await runMigrations(db, { snapshot: writePreMigrationSnapshot });

  await seedDefaults(db);
}

async function seedDefaults(db: Awaited<ReturnType<typeof getDatabase>>) {
  const existing = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM categories'
  );

  if (existing?.count === 0) {
    const defaultCategories = [
      { name: 'Food', icon: 'fast-food', is_default: 1 },
      { name: 'Bills', icon: 'receipt', is_default: 1 },
      { name: 'Transport', icon: 'car', is_default: 1 },
      { name: 'Rent', icon: 'home', is_default: 1 },
      { name: 'Business', icon: 'briefcase', is_default: 1 },
      { name: 'Donation', icon: 'heart', is_default: 1 },
      { name: 'Other', icon: 'ellipsis-horizontal', is_default: 1 },
    ];

    for (const cat of defaultCategories) {
      await db.runAsync(
        'INSERT INTO categories (name, icon, is_default) VALUES (?, ?, ?)',
        [cat.name, cat.icon, cat.is_default]
      );
    }
  }

  const defaultSettings = [
    { key: 'default_sadqa_percent', value: '2.5' },
    { key: 'reminder_time', value: '21:00' },
    { key: 'reminder_enabled', value: 'false' },
    { key: 'sadqa_reminder_enabled', value: 'false' },
    { key: 'sadqa_reminder_day', value: '1' },
    { key: 'backup_enabled', value: 'false' },
  ];

  for (const setting of defaultSettings) {
    await db.runAsync(
      'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)',
      [setting.key, setting.value]
    );
  }
}