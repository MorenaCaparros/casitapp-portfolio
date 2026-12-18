import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { registerPushToken, unregisterPushToken } from '@/features/notifications/api';
import { appStorage } from '@/lib/appStorage';

/**
 * 'registered': listo. 'denied': la persona no dio el permiso. 'unavailable': este entorno no puede
 * (Expo Go, simulador, web o todavía no hay un proyecto de Expo/EAS con su projectId).
 */
export type PushStatus = 'registered' | 'denied' | 'unavailable';

const TOKEN_KEY = 'push.token';

export const isPushEnabled = () => appStorage.getItem(TOKEN_KEY) !== null;

function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

/** Pide el permiso, obtiene el token del celular y lo registra en el servidor. */
export async function enablePush(): Promise<PushStatus> {
  if (Platform.OS === 'web' || !Device.isDevice || !projectId()) return 'unavailable';

  try {
    // Se carga recién acá: en Expo Go (Android) el módulo de push no está disponible.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Notifications = require('expo-notifications') as typeof import('expo-notifications');

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Avisos',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return 'denied';

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: projectId() });
    await registerPushToken(token, Platform.OS === 'ios' ? 'ios' : 'android');
    appStorage.setItem(TOKEN_KEY, token);
    return 'registered';
  } catch {
    return 'unavailable';
  }
}

export async function disablePush(): Promise<void> {
  const token = appStorage.getItem(TOKEN_KEY);
  if (!token) return;
  appStorage.removeItem(TOKEN_KEY);
  try {
    await unregisterPushToken(token);
  } catch {
    // Sin conexión: el token queda en el servidor, pero este celular ya no lo usa.
  }
}
