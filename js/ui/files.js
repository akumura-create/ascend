// Imported books are too big for localStorage, so their contents live in IndexedDB.
const DB = 'ascend-files';
const STORE = 'books';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('The phone could not save that file. It may be low on space.'));
    });
  } finally { db.close(); }
}

export const putFile = (id, value) => run('readwrite', (s) => s.put(value, id));
export const getFile = (id) => run('readonly', (s) => s.get(id));
export const getCover = (id) => run('readonly', (s) => s.get(`cover:${id}`)).catch(() => null);
export const putCover = (id, url) => run('readwrite', (s) => s.put(url, `cover:${id}`)).catch(() => {});
export const deleteFile = (id) => Promise.all([id, `cover:${id}`].map((key) => run('readwrite', (s) => s.delete(key)).catch(() => {})));
