// BoliFlow POS — Offline Database
// Native IndexedDB wrapper for offline-first persistence

const DB_NAME = 'BoliFlowPOS';
const DB_VERSION = 2;
const STORES = ['products', 'categories', 'customers', 'orders', 'settings', 'payments', 'syncQueue', 'expenses'];

let dbInstance = null;

function openDB() {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB not supported'));
  }
  if (dbInstance) return Promise.resolve(dbInstance);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      STORES.forEach(name => {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: 'id' });
        }
      });
    };

    request.onsuccess = (event) => {
      dbInstance = event.target.result;
      resolve(dbInstance);
    };

    request.onerror = (event) => {
      console.error('[OfflineDB] Open failed:', event.target.error);
      reject(event.target.error);
    };
  });
}

async function getAll(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

async function get(storeName, key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const request = store.get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function put(storeName, data) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const request = store.put(data);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function putAll(storeName, items) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    items.forEach(item => store.put(item));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function del(storeName, key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const request = store.delete(key);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

async function clear(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const request = store.clear();
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

async function count(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const request = store.count();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// ── Sync Queue Helpers ──

async function queueAction(type, payload) {
  const action = {
    id: `sync_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    type,
    payload,
    createdAt: new Date().toISOString(),
    synced: false,
    retryCount: 0,
  };
  try {
    await put('syncQueue', action);
  } catch (err) {
    // Graceful fallback when running in Node.js or when IndexedDB is not supported
  }
  return action;
}

async function getPendingActions() {
  const all = await getAll('syncQueue');
  return all.filter(a => !a.synced).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

async function markSynced(actionId) {
  const action = await get('syncQueue', actionId);
  if (action) {
    action.synced = true;
    action.syncedAt = new Date().toISOString();
    await put('syncQueue', action);
  }
}

async function removeAction(actionId) {
  await del('syncQueue', actionId);
}

async function getSyncQueueSize() {
  const all = await getAll('syncQueue');
  return all.filter(a => !a.synced).length;
}

async function clearSyncedActions() {
  const all = await getAll('syncQueue');
  const synced = all.filter(a => a.synced);
  for (const action of synced) {
    await del('syncQueue', action.id);
  }
}

export const offlineDB = {
  getAll,
  get,
  put,
  putAll,
  del,
  clear,
  count,
  queueAction,
  getPendingActions,
  markSynced,
  removeAction,
  getSyncQueueSize,
  clearSyncedActions,
  openDB,
};
