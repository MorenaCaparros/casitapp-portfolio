import type { QueryClient } from '@tanstack/react-query';
import { onlineManager } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { useSyncExternalStore } from 'react';

import { actionQueue } from '@/lib/actions';

/**
 * Manda lo pendiente cuando vuelve la conexión, al abrir la app y al volver a primer plano.
 * Después recarga los datos para mostrar lo que el servidor decidió.
 */
export function startOfflineSync(client: QueryClient): () => void {
  const run = async () => {
    if (!onlineManager.isOnline() || actionQueue.size() === 0) return;
    const result = await actionQueue.flush();
    if (result.sent > 0 || result.failed > 0) await client.invalidateQueries();
  };

  const unsubscribeOnline = onlineManager.subscribe((online) => {
    if (online) void run();
  });
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') void run();
  });
  void run();

  return () => {
    unsubscribeOnline();
    appState.remove();
  };
}

export function useQueueSnapshot() {
  return useSyncExternalStore(
    actionQueue.subscribe,
    actionQueue.getSnapshot,
    actionQueue.getSnapshot,
  );
}
