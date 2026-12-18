import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

/** Al tocar un aviso se abre la pantalla que indica (`data.route`), solo rutas internas conocidas. */
const ALLOWED_ROUTES = new Set(['/home', '/vouchers']);

export function useNotificationTaps() {
  const router = useRouter();

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let remove: (() => void) | undefined;
    try {
      // Se carga recién acá: en Expo Go (Android) el módulo de push no está disponible.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Notifications = require('expo-notifications') as typeof import('expo-notifications');
      const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
        const route = response.notification.request.content.data?.route;
        if (typeof route === 'string' && ALLOWED_ROUTES.has(route)) router.push(route);
      });
      remove = () => subscription.remove();
    } catch {
      // Sin módulo de avisos no hay nada que escuchar.
    }
    return () => remove?.();
  }, [router]);
}
