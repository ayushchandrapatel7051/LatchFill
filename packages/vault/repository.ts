import { parseEnvelope, type Envelope } from './codec';

const store = 'encrypted';
const slot = 'current';

function connect() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('latchfill', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(Error('Vault unavailable'));
  });
}

async function transact(signal: AbortSignal, change?: {
  expected: string | undefined;
  next: string | undefined;
}) {
  signal.throwIfAborted();
  const db = await connect();
  try {
    signal.throwIfAborted();
    return await new Promise<string | undefined>((resolve, reject) => {
      const tx = db.transaction(store, change ? 'readwrite' : 'readonly');
      const abort = () => {
        try { tx.abort(); } catch { /* Transaction already finished. */ }
      };
      signal.addEventListener('abort', abort, { once: true });
      let value: string | undefined;
      tx.onabort = () => {
        signal.removeEventListener('abort', abort);
        reject(Error('Vault changed or unavailable'));
      };
      tx.oncomplete = () => {
        signal.removeEventListener('abort', abort);
        resolve(value);
      };
      const objectStore = tx.objectStore(store);
      const request = objectStore.get(slot);
      request.onsuccess = () => {
        value = request.result;
        if (value !== undefined && typeof value !== 'string') return abort();
        if (!change) return;
        if (value !== change.expected || signal.aborted) return abort();
        try {
          if (change.next === undefined) objectStore.delete(slot);
          else objectStore.put(change.next, slot);
        } catch { abort(); }
      };
    });
  } finally { db.close(); }
}

export async function readVault(signal: AbortSignal) {
  signal.throwIfAborted();
  if (!(await indexedDB.databases()).some(db => db.name === 'latchfill')) return undefined;
  return transact(signal);
}

export async function commit(expected: Envelope | undefined, next: Envelope, signal: AbortSignal) {
  const raw = JSON.stringify(next);
  const checked = parseEnvelope(raw);
  if (expected && (checked.id !== expected.id || checked.revision !== expected.revision + 1)) throw Error();
  // Compare the whole previous encrypted record, including identity and revision.
  await transact(signal, { expected: expected && JSON.stringify(expected), next: raw });
}

export async function reset(expected: string, confirmation: string, signal: AbortSignal) {
  if (confirmation !== 'RESET' || typeof expected !== 'string') throw Error();
  await transact(signal, { expected, next: undefined });
}
