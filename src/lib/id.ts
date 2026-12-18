import * as Crypto from 'expo-crypto';

/** Id único generado en el cliente (identifica una acción encolada para que reenviarla no la duplique). */
export function newId(): string {
  return Crypto.randomUUID();
}
