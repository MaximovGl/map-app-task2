import * as SQLite from 'expo-sqlite';
import { Marker, MarkerImage } from '@/types';

const logDb = (operation: string, details?: unknown) => {
  if (__DEV__) {
    console.log(`[DB] ${operation}`, details ?? '');
  }
};

export async function addMarker(
  db: SQLite.SQLiteDatabase,
  latitude: number,
  longitude: number
): Promise<number> {
  try {
    logDb('addMarker', { latitude, longitude });
    const result = await db.runAsync(
      'INSERT INTO markers (latitude, longitude) VALUES (?, ?);',
      latitude,
      longitude
    );
    return result.lastInsertRowId;
  } catch (error) {
    console.error('[DB] Ошибка addMarker:', error);
    throw error;
  }
}

export async function deleteMarker(
  db: SQLite.SQLiteDatabase,
  id: number
): Promise<void> {
  try {
    logDb('deleteMarker', { id });

    await db.withTransactionAsync(async () => {
      const existing = await db.getFirstAsync<{ id: number }>(
        'SELECT id FROM markers WHERE id = ?;',
        id
      );

      if (!existing) {
        throw new Error(`Маркер с id=${id} не найден`);
      }

      await db.runAsync('DELETE FROM marker_images WHERE marker_id = ?;', id);
      await db.runAsync('DELETE FROM markers WHERE id = ?;', id);
    });
  } catch (error) {
    console.error('[DB] Ошибка транзакции deleteMarker:', error);
    throw error;
  }
}

export async function getMarkers(db: SQLite.SQLiteDatabase): Promise<Marker[]> {
  try {
    logDb('getMarkers');
    return await db.getAllAsync<Marker>(
      'SELECT id, latitude, longitude, created_at FROM markers ORDER BY id ASC;'
    );
  } catch (error) {
    console.error('[DB] Ошибка getMarkers:', error);
    throw error;
  }
}

export async function getMarkerById(
  db: SQLite.SQLiteDatabase,
  id: number
): Promise<Marker | null> {
  try {
    logDb('getMarkerById', { id });
    const row = await db.getFirstAsync<Marker>(
      'SELECT id, latitude, longitude, created_at FROM markers WHERE id = ?;',
      id
    );
    return row ?? null;
  } catch (error) {
    console.error('[DB] Ошибка getMarkerById:', error);
    throw error;
  }
}

export async function addImage(
  db: SQLite.SQLiteDatabase,
  markerId: number,
  uri: string
): Promise<number> {
  try {
    logDb('addImage', { markerId });
    const result = await db.runAsync(
      'INSERT INTO marker_images (marker_id, uri) VALUES (?, ?);',
      markerId,
      uri
    );
    return result.lastInsertRowId;
  } catch (error) {
    console.error('[DB] Ошибка ограничения/вставки addImage:', error);
    throw new Error('Не удалось добавить изображение: маркер не найден или нарушено ограничение БД');
  }
}

export async function deleteImage(
  db: SQLite.SQLiteDatabase,
  id: number
): Promise<void> {
  try {
    logDb('deleteImage', { id });
    const result = await db.runAsync(
      'DELETE FROM marker_images WHERE id = ?;',
      id
    );

    if (result.changes === 0) {
      throw new Error(`Изображение с id=${id} не найдено`);
    }
  } catch (error) {
    console.error('[DB] Ошибка deleteImage:', error);
    throw error;
  }
}

export async function getMarkerImages(
  db: SQLite.SQLiteDatabase,
  markerId: number
): Promise<MarkerImage[]> {
  try {
    logDb('getMarkerImages', { markerId });
    return await db.getAllAsync<MarkerImage>(
      'SELECT id, marker_id, uri, created_at FROM marker_images WHERE marker_id = ? ORDER BY id ASC;',
      markerId
    );
  } catch (error) {
    console.error('[DB] Ошибка getMarkerImages:', error);
    throw error;
  }
}