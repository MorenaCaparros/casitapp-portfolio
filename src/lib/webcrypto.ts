import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

/**
 * El login con PKCE necesita números aleatorios seguros y SHA-256 con la forma de la web. El celular no los
 * trae: sin esto, supabase-js usaría `Math.random` y mandaría el verificador sin cifrar.
 */
export function installWebCrypto() {
  if (Platform.OS === 'web') return;
  const target = globalThis as unknown as { crypto?: Record<string, unknown> };
  if (target.crypto?.subtle) return;
  target.crypto = {
    ...target.crypto,
    getRandomValues: Crypto.getRandomValues,
    subtle: {
      digest: (_algorithm: string, data: BufferSource) =>
        Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, data),
    },
  };
}
