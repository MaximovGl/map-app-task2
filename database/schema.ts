import * as SQLite from 'expo-sqlite';

const DB_NAME = 'markers.db';
const DB_VERSION = 1;

export async function initDatabase(): Promise<SQLite.SQLiteDatabase> {
  try {
    const db = await SQLite.openDatabaseAsync(DB_NAME);

    await db.execAsync('PRAGMA foreign_keys = ON;');

    const versionRow = await db.getFirstAsync<{ user_version: number }>(
      'PRAGMA user_version;'
    );
    const currentVersion = versionRow?.user_version ?? 0;

    if (currentVersion < DB_VERSION) {
      await db.withTransactionAsync(async () => {
        await db.execAsync(`
          CREATE TABLE IF NOT EXISTS markers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
          );

          CREATE TABLE IF NOT EXISTS marker_images (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            marker_id INTEGER NOT NULL,
            uri TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (marker_id) REFERENCES markers (id) ON DELETE CASCADE
          );
        `);

        await db.execAsync(`PRAGMA user_version = ${DB_VERSION};`);
      });
    }

    if (__DEV__) {
      console.log(`[DB] Инициализация завершена, версия: ${DB_VERSION}`);
    }

    return db;
  } catch (error) {
    console.error('[DB] Ошибка инициализации базы данных:', error);
    throw error;
  }
}
