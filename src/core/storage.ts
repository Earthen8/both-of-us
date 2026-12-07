const DB_NAME = 'booth-of-us-db';
const DB_VERSION = 1;
const STORE_KV = 'kv';

class LocalStorageBackend {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private memory = new Map<string, unknown>();
  isDegraded = false;

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    if (typeof indexedDB === 'undefined') {
      this.isDegraded = true;
      return Promise.reject(new Error('IndexedDB unavailable'));
    }

    this.dbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_KV)) {
            db.createObjectStore(STORE_KV);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
      } catch (err) {
        reject(err);
      }
    });
    return this.dbPromise;
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const db = await this.openDb();
      return await new Promise<T | null>((resolve, reject) => {
        const tx = db.transaction(STORE_KV, 'readonly');
        const req = tx.objectStore(STORE_KV).get(key);
        req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      this.isDegraded = true;
      return (this.memory.get(key) as T | undefined) ?? null;
    }
  }

  async set<T>(key: string, value: T): Promise<void> {
    this.memory.set(key, value);
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_KV, 'readwrite');
        tx.objectStore(STORE_KV).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      this.isDegraded = true;
    }
  }

  async remove(key: string): Promise<void> {
    this.memory.delete(key);
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_KV, 'readwrite');
        tx.objectStore(STORE_KV).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      this.isDegraded = true;
    }
  }
}

export const storage = new LocalStorageBackend();
