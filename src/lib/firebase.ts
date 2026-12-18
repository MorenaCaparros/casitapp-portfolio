import { Platform } from 'react-native';

import { onAnalyticsActiveChange, setAnalyticsProvider } from '@/lib/analytics';

/**
 * Conecta Firebase (Analytics y Crashlytics). Todo arranca APAGADO (`firebase.json`) y solo se enciende con el
 * consentimiento de un adulto y fuera del modo niño (`configureAnalytics` avisa). Sin identificadores de
 * personas: nunca se llama a `setUserId` ni se manda nada más que los eventos permitidos en `analytics.ts`.
 *
 * Es código nativo: en la web, en Expo Go o en los tests no está y no pasa nada.
 */
export function initFirebase(): void {
  if (Platform.OS === 'web') return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const analytics = require('@react-native-firebase/analytics');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const crashlytics = require('@react-native-firebase/crashlytics');
    const analyticsInstance = analytics.getAnalytics();
    const crashlyticsInstance = crashlytics.getCrashlytics();

    setAnalyticsProvider({
      logEvent: (name, params) => {
        void analytics.logEvent(analyticsInstance, name, params);
      },
    });
    const apply = (active: boolean) => {
      void analytics.setAnalyticsCollectionEnabled(analyticsInstance, active);
      void crashlytics.setCrashlyticsCollectionEnabled(crashlyticsInstance, active);
    };
    // Primero apagado: la preferencia guardada de una sesión anterior (otra persona) no vale.
    apply(false);
    let wasActive = false;
    onAnalyticsActiveChange((active) => {
      apply(active);
      if (wasActive && !active) {
        // Al apagarse (modo niño, otra cuenta, se retiró el permiso) no queda nada de antes por mandar.
        void analytics.resetAnalyticsData(analyticsInstance);
        void crashlytics.deleteUnsentReports(crashlyticsInstance);
      }
      wasActive = active;
    });
  } catch {
    // Sin el módulo nativo (Expo Go, web, tests) la analítica simplemente no hace nada.
  }
}
