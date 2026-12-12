import { CustomSound, Reminder } from '../types/reminder';

const DB_NAME = 'ringnote_reminders_db';
const DB_VERSION = 2;
const REMINDERS_STORE = 'reminders';
const CUSTOM_SOUNDS_STORE = 'custom_sounds';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(REMINDERS_STORE)) {
        const store = db.createObjectStore(REMINDERS_STORE, { keyPath: 'id' });
        store.createIndex('scheduledAt', 'scheduledAt', { unique: false });
        store.createIndex('status', 'status', { unique: false });
      }
      if (!db.objectStoreNames.contains(CUSTOM_SOUNDS_STORE)) {
        const soundStore = db.createObjectStore(CUSTOM_SOUNDS_STORE, { keyPath: 'id' });
        soundStore.createIndex('kind', 'kind', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open IndexedDB.'));
    };
  });

  return dbPromise;
}

export async function getAllReminders(): Promise<Reminder[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(REMINDERS_STORE, 'readonly');
    const store = tx.objectStore(REMINDERS_STORE);
    const request = store.getAll();

    request.onsuccess = () => {
      const items = (request.result as Reminder[]) ?? [];
      resolve(items);
    };
    request.onerror = () => reject(request.error ?? new Error('Failed to load reminders.'));
  });
}

export async function saveReminder(reminder: Reminder): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(REMINDERS_STORE, 'readwrite');
    const store = tx.objectStore(REMINDERS_STORE);
    store.put(reminder);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save reminder.'));
  });
}

export async function saveMultipleReminders(reminders: Reminder[]): Promise<void> {
  if (reminders.length === 0) return;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(REMINDERS_STORE, 'readwrite');
    const store = tx.objectStore(REMINDERS_STORE);
    for (const r of reminders) {
      store.put(r);
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save reminders.'));
  });
}

export async function deleteReminder(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(REMINDERS_STORE, 'readwrite');
    const store = tx.objectStore(REMINDERS_STORE);
    store.delete(id);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete reminder.'));
  });
}

export async function deleteMultipleReminders(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(REMINDERS_STORE, 'readwrite');
    const store = tx.objectStore(REMINDERS_STORE);
    for (const id of ids) {
      store.delete(id);
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to clear reminders.'));
  });
}

export async function getAllCustomSounds(): Promise<CustomSound[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CUSTOM_SOUNDS_STORE, 'readonly');
    const store = tx.objectStore(CUSTOM_SOUNDS_STORE);
    const request = store.getAll();

    request.onsuccess = () => {
      const items = (request.result as CustomSound[]) ?? [];
      items.sort((a, b) => a.createdAt - b.createdAt);
      resolve(items);
    };
    request.onerror = () => reject(request.error ?? new Error('Failed to load custom sounds.'));
  });
}

export async function saveCustomSound(sound: CustomSound): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CUSTOM_SOUNDS_STORE, 'readwrite');
    const store = tx.objectStore(CUSTOM_SOUNDS_STORE);
    store.put(sound);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save custom sound.'));
  });
}

export async function deleteCustomSound(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CUSTOM_SOUNDS_STORE, 'readwrite');
    const store = tx.objectStore(CUSTOM_SOUNDS_STORE);
    store.delete(id);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete custom sound.'));
  });
}
