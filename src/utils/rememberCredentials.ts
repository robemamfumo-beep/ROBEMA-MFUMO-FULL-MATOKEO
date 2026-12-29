const DB_NAME = 'robema_remember_vault';
const DB_VERSION = 1;
const STORE_NAME = 'credentials';
const KEY_ID = 'device_aes_key';
const CRED_ID = 'saved_login';

const REMEMBER_FLAG_KEY = 'robema_remember_me';
const REMEMBER_EMAIL_KEY = 'robema_remembered_email';

interface EncryptedPayload {
  iv: Uint8Array;
  ciphertext: ArrayBuffer;
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open vault'));
  });
}

function idbGet<T>(db: IDBDatabase, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function idbPut(db: IDBDatabase, key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function idbClear(db: IDBDatabase): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function getOrCreateDeviceKey(db: IDBDatabase): Promise<CryptoKey> {
  const existing = await idbGet<CryptoKey>(db, KEY_ID);
  if (existing) return existing;
  const key = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  await idbPut(db, KEY_ID, key);
  return key;
}

export function isRememberEnabled(): boolean {
  try {
    return localStorage.getItem(REMEMBER_FLAG_KEY) !== '0';
  } catch {
    return true;
  }
}

export function getRememberedEmail(): string {
  try {
    if (!isRememberEnabled()) return '';
    return localStorage.getItem(REMEMBER_EMAIL_KEY) || '';
  } catch {
    return '';
  }
}

export async function saveRememberedCredentials(
  username: string,
  password: string,
  remember: boolean
): Promise<void> {
  try {
    localStorage.setItem(REMEMBER_FLAG_KEY, remember ? '1' : '0');
    if (!remember) {
      localStorage.removeItem(REMEMBER_EMAIL_KEY);
      await clearRememberedCredentials();
      return;
    }
    const cleanUser = username.trim();
    if (cleanUser) {
      localStorage.setItem(REMEMBER_EMAIL_KEY, cleanUser);
    }
    if (!cleanUser || !password) return;
    if (typeof crypto === 'undefined' || !crypto.subtle) return;

    const db = await openVaultDb();
    try {
      const key = await getOrCreateDeviceKey(db);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encoded = new TextEncoder().encode(JSON.stringify({ u: cleanUser, p: password }));
      const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
      await idbPut(db, CRED_ID, { iv, ciphertext } satisfies EncryptedPayload);
    } finally {
      db.close();
    }
  } catch {
    // Ignore storage/crypto unavailability
  }
}

export async function loadRememberedCredentials(): Promise<{
  username: string;
  password: string;
} | null> {
  if (!isRememberEnabled()) return null;
  const fallbackEmail = getRememberedEmail();

  try {
    if (typeof crypto === 'undefined' || !crypto.subtle) {
      return fallbackEmail ? { username: fallbackEmail, password: '' } : null;
    }
    const db = await openVaultDb();
    try {
      const key = await idbGet<CryptoKey>(db, KEY_ID);
      const payload = await idbGet<EncryptedPayload>(db, CRED_ID);
      if (!key || !payload?.iv || !payload?.ciphertext) {
        return fallbackEmail ? { username: fallbackEmail, password: '' } : null;
      }
      const decrypted = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: new Uint8Array(payload.iv) },
        key,
        payload.ciphertext
      );
      const parsed = JSON.parse(new TextDecoder().decode(decrypted)) as {
        u?: string;
        p?: string;
      };
      if (typeof parsed.u === 'string' && typeof parsed.p === 'string') {
        return { username: parsed.u, password: parsed.p };
      }
    } finally {
      db.close();
    }
  } catch {
    // Corrupted or unavailable vault falls back cleanly
  }

  return fallbackEmail ? { username: fallbackEmail, password: '' } : null;
}

export async function clearRememberedPasswordOnly(): Promise<void> {
  try {
    const db = await openVaultDb();
    try {
      await idbClear(db);
    } finally {
      db.close();
    }
  } catch {
    // ignore
  }
}

export async function clearRememberedCredentials(): Promise<void> {
  try {
    localStorage.setItem(REMEMBER_FLAG_KEY, '0');
    localStorage.removeItem(REMEMBER_EMAIL_KEY);
  } catch {
    // ignore
  }
  try {
    const db = await openVaultDb();
    try {
      await idbClear(db);
    } finally {
      db.close();
    }
  } catch {
    // ignore
  }
}
