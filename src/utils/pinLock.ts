const PIN_ENABLED_KEY = 'ringnote_pin_enabled';
const PIN_HASH_KEY = 'ringnote_pin_hash';

/**
 * Deterministic salted hash for local 4-digit PIN storage so raw PIN digits
 * are not persisted in plaintext in localStorage.
 */
function hashPin(pin: string): string {
  const salted = `ringnote::v1::${pin}::lock`;
  let h1 = 0xdeadbeef ^ salted.length;
  let h2 = 0x41c6ce57 ^ salted.length;
  for (let i = 0; i < salted.length; i++) {
    const ch = salted.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function isPinLockEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.localStorage.getItem(PIN_ENABLED_KEY) === 'true' &&
    Boolean(window.localStorage.getItem(PIN_HASH_KEY))
  );
}

export function hasSavedPin(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.localStorage.getItem(PIN_HASH_KEY));
}

export function savePinAndEnable(pin: string): void {
  if (!/^\d{4}$/.test(pin)) {
    throw new Error('PIN must be exactly 4 digits.');
  }
  window.localStorage.setItem(PIN_HASH_KEY, hashPin(pin));
  window.localStorage.setItem(PIN_ENABLED_KEY, 'true');
}

export function verifyPin(pin: string): boolean {
  if (typeof window === 'undefined') return false;
  const savedHash = window.localStorage.getItem(PIN_HASH_KEY);
  if (!savedHash) return false;
  return hashPin(pin) === savedHash;
}

export function disablePinLock(): void {
  window.localStorage.setItem(PIN_ENABLED_KEY, 'false');
}

export function removePinCompletely(): void {
  window.localStorage.removeItem(PIN_ENABLED_KEY);
  window.localStorage.removeItem(PIN_HASH_KEY);
}
