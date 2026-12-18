import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

type LocalAuth = typeof import('expo-local-authentication');

/** Solo se carga si el build instalado trae el módulo nativo (en un build viejo y en web no hace nada). */
function load(): LocalAuth | null {
  if (Platform.OS === 'web' || !requireOptionalNativeModule('ExpoLocalAuthentication')) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-local-authentication') as LocalAuth;
}

/** ¿El celular tiene huella, cara, PIN o patrón? */
export async function isDeviceLockAvailable(): Promise<boolean> {
  const auth = load();
  if (!auth) return false;
  try {
    return (await auth.getEnrolledLevelAsync()) !== auth.SecurityLevel.NONE;
  } catch {
    return false;
  }
}

/** Pide huella o cara; si no, el PIN o patrón del celular. */
export async function authenticate(promptMessage: string): Promise<boolean> {
  const auth = load();
  if (!auth) return false;
  try {
    const result = await auth.authenticateAsync({ promptMessage, disableDeviceFallback: false });
    return result.success;
  } catch {
    return false;
  }
}
