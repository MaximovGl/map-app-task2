import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import * as SQLite from 'expo-sqlite';
import { Marker, MarkerImage } from '@/types';
import { initDatabase } from '@/database/schema';
import * as operations from '@/database/operations';

interface DatabaseContextType {
  db: SQLite.SQLiteDatabase | null;
  isLoading: boolean;
  error: Error | null;
  retryInit: () => Promise<void>;

  addMarker: (latitude: number, longitude: number) => Promise<number>;
  deleteMarker: (id: number) => Promise<void>;
  getMarkers: () => Promise<Marker[]>;
  getMarkerById: (id: number) => Promise<Marker | null>;

  addImage: (markerId: number, uri: string) => Promise<number>;
  deleteImage: (id: number) => Promise<void>;
  getMarkerImages: (markerId: number) => Promise<MarkerImage[]>;
}

const DatabaseContext = createContext<DatabaseContextType | undefined>(undefined);

export const DatabaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<SQLite.SQLiteDatabase | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | null>(null);
  const dbRef = useRef<SQLite.SQLiteDatabase | null>(null);
  const isMountedRef = useRef<boolean>(true);

  const connect = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const database = await initDatabase();

      if (!isMountedRef.current) {
        await database.closeAsync().catch(() => {});
        return;
      }

      dbRef.current = database;
      setDb(database);
      setIsLoading(false);
    } catch (err) {
      const dbError = err instanceof Error ? err : new Error(String(err));
      console.error('[DatabaseContext] Ошибка подключения к БД:', dbError);

      if (isMountedRef.current) {
        setError(dbError);
        setDb(null);
        dbRef.current = null;
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    connect();

    return () => {
      isMountedRef.current = false;
      const currentDb = dbRef.current;
      dbRef.current = null;
      setDb(null);
      if (currentDb) {
        currentDb.closeAsync().catch((closeError) => {
          console.error('[DatabaseContext] Ошибка закрытия БД:', closeError);
        });
      }
    };
  }, [connect]);

  const retryInit = useCallback(async () => {
    await connect();
  }, [connect]);

  const requireDb = (): SQLite.SQLiteDatabase => {
    if (!dbRef.current) {
      throw new Error('База данных ещё не инициализирована');
    }
    return dbRef.current;
  };

  const value: DatabaseContextType = {
    db,
    isLoading,
    error,
    retryInit,

    addMarker: async (latitude, longitude) => {
      try {
        return await operations.addMarker(requireDb(), latitude, longitude);
      } catch (err) {
        console.error('[DatabaseContext] addMarker:', err);
        throw err;
      }
    },

    deleteMarker: async (id) => {
      try {
        await operations.deleteMarker(requireDb(), id);
      } catch (err) {
        console.error('[DatabaseContext] deleteMarker:', err);
        throw err;
      }
    },

    getMarkers: async () => {
      try {
        return await operations.getMarkers(requireDb());
      } catch (err) {
        console.error('[DatabaseContext] getMarkers:', err);
        throw err;
      }
    },

    getMarkerById: async (id) => {
      try {
        return await operations.getMarkerById(requireDb(), id);
      } catch (err) {
        console.error('[DatabaseContext] getMarkerById:', err);
        throw err;
      }
    },

    addImage: async (markerId, uri) => {
      try {
        return await operations.addImage(requireDb(), markerId, uri);
      } catch (err) {
        console.error('[DatabaseContext] addImage:', err);
        throw err;
      }
    },

    deleteImage: async (id) => {
      try {
        await operations.deleteImage(requireDb(), id);
      } catch (err) {
        console.error('[DatabaseContext] deleteImage:', err);
        throw err;
      }
    },

    getMarkerImages: async (markerId) => {
      try {
        return await operations.getMarkerImages(requireDb(), markerId);
      } catch (err) {
        console.error('[DatabaseContext] getMarkerImages:', err);
        throw err;
      }
    },
  };

  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
};

export const useDatabase = (): DatabaseContextType => {
  const context = useContext(DatabaseContext);
  if (!context) {
    throw new Error('useDatabase должен использоваться внутри DatabaseProvider');
  }
  return context;
};