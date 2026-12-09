import type { PhotoMemoryEntry } from '../utils/lifeMetrics';

const DB_NAME = 'vela_media_cache_v1';
const STORE_NAME = 'photos';
const DB_VERSION = 1;

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadAllLocalPhotos(): Promise<Record<string, PhotoMemoryEntry[]>> {
  const db = await openMediaDb();
  if (!db) return {};
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const grouped: Record<string, PhotoMemoryEntry[]> = {};
        const items = (req.result || []) as PhotoMemoryEntry[];
        for (const item of items) {
          if (!item?.dateKey || !item?.dataUrl) continue;
          if (!grouped[item.dateKey]) grouped[item.dateKey] = [];
          grouped[item.dateKey].push(item);
        }
        resolve(grouped);
      };
      req.onerror = () => resolve({});
    } catch {
      resolve({});
    }
  });
}

export async function saveAllLocalPhotos(photosByDate: Record<string, PhotoMemoryEntry[]>): Promise<void> {
  const db = await openMediaDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      for (const [dateKey, list] of Object.entries(photosByDate || {})) {
        if (!Array.isArray(list)) continue;
        for (const item of list) {
          if (!item?.id || !item?.dataUrl) continue;
          store.put({ ...item, dateKey });
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
