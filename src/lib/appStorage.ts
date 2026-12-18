import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** Almacenamiento clave-valor sincrónico (lo que usan la caché de consultas y la cola sin conexión). */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createMemoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

const WEB_PREFIX = 'casitapp.';
const webStorage: KeyValueStorage = {
  getItem: (key) =>
    typeof localStorage === 'undefined' ? null : localStorage.getItem(WEB_PREFIX + key),
  setItem: (key, value) => {
    if (typeof localStorage !== 'undefined') localStorage.setItem(WEB_PREFIX + key, value);
  },
  removeItem: (key) => {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(WEB_PREFIX + key);
  },
};

// Hasta que se inicializa, la app escribe en memoria; la raíz espera `initAppStorage()` antes de mostrar nada.
let current: KeyValueStorage = createMemoryStorage();

export const appStorage: KeyValueStorage = {
  getItem: (key) => current.getItem(key),
  setItem: (key, value) => current.setItem(key, value),
  removeItem: (key) => current.removeItem(key),
};

/** Para tests: cambia la implementación detrás de `appStorage`. */
export function setAppStorage(storage: KeyValueStorage) {
  current = storage;
}

const KEY_NAME = 'casitapp.storage.key';
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Clave de cifrado de MMKV (hasta 16 bytes), guardada en el Keychain / Keystore. */
async function getEncryptionKey(): Promise<string> {
  const existing = await SecureStore.getItemAsync(KEY_NAME);
  if (existing) return existing;
  const key = Array.from(
    Crypto.getRandomBytes(16),
    (byte) => ALPHABET[byte % ALPHABET.length],
  ).join('');
  await SecureStore.setItemAsync(KEY_NAME, key);
  return key;
}

export type StorageMode = 'encrypted' | 'web' | 'memory';

/**
 * Celular: MMKV cifrado (necesita un development build; en Expo Go no existe el módulo nativo y se cae a
 * memoria: la app anda pero no guarda nada entre aperturas). Web: localStorage (solo desarrollo).
 */
export async function initAppStorage(): Promise<StorageMode> {
  if (Platform.OS === 'web') {
    current = webStorage;
    return 'web';
  }
  try {
    const encryptionKey = await getEncryptionKey();
    const { createMMKV } = await import('react-native-mmkv');
    const mmkv = createMMKV({ id: 'casitapp', encryptionKey });
    current = {
      getItem: (key) => mmkv.getString(key) ?? null,
      setItem: (key, value) => mmkv.set(key, value),
      removeItem: (key) => void mmkv.remove(key),
    };
    return 'encrypted';
  } catch (error) {
    console.warn('MMKV no está disponible (¿Expo Go?): no se guarda nada sin conexión.', error);
    current = createMemoryStorage();
    return 'memory';
  }
}
