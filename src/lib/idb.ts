/** Minimal promise-based IndexedDB key/value store (projects, font bytes, uploaded video and music, autosave). */

const DB_NAME = 'branding-studio';
const DB_VERSION = 2;
export type StoreName = 'projects' | 'fonts' | 'meta' | 'media';

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of ['projects', 'fonts', 'meta', 'media']) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s);
    };
    req.onsuccess = () => {
      // A newer version opening in another tab (an update) takes over: let it.
      req.result.onversionchange = () => { req.result.close(); dbPromise = null; };
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

/**
 * Reads resolve with their result; writes resolve only once the transaction has committed, so a
 * write the browser aborts afterwards (storage full) is reported as a failure, not a success.
 */
async function tx<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    let t: IDBTransaction;
    try { t = db.transaction(store, mode); } catch (e) { dbPromise = null; reject(e); return; }
    let req: IDBRequest<T>;
    try { req = fn(t.objectStore(store)); } catch (e) { reject(e); return; }
    req.onerror = () => reject(req.error);
    if (mode === 'readonly') req.onsuccess = () => resolve(req.result);
    else t.oncomplete = () => resolve(req.result);
    t.onabort = () => reject(t.error ?? req.error ?? new Error('the browser stopped the save'));
  });
}

export const idbGet = <T,>(store: StoreName, key: string) => tx<T | undefined>(store, 'readonly', (s) => s.get(key));
export const idbSet = (store: StoreName, key: string, value: unknown) => tx(store, 'readwrite', (s) => s.put(value, key));
export const idbDel = (store: StoreName, key: string) => tx(store, 'readwrite', (s) => s.delete(key));
export const idbKeys = (store: StoreName) => tx<IDBValidKey[]>(store, 'readonly', (s) => s.getAllKeys());
