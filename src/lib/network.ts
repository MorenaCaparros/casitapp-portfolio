import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

/** Conecta el estado de red del celular con TanStack Query. En web ya lo hacen los eventos del navegador. */
export function setupNetworkListener(): () => void {
  if (Platform.OS === 'web') return () => {};
  return NetInfo.addEventListener((state) => {
    onlineManager.setOnline(!!state.isConnected && state.isInternetReachable !== false);
  });
}

export function useIsOnline(): boolean {
  return useSyncExternalStore(
    (listener) => onlineManager.subscribe(listener),
    () => onlineManager.isOnline(),
    () => true,
  );
}

export { isNetworkError } from '@/lib/networkError';
