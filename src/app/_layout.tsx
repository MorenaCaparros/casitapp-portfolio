import '../global.css';
import '@/lib/i18n';

import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useEffect, useMemo, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Loading } from '@/components/Loading';
import { signOut } from '@/features/auth/api';
import { useAuthBootstrap } from '@/features/auth/useAuthBootstrap';
import { LockGate } from '@/features/lock/LockGate';
import { useMembership } from '@/features/household/hooks';
import { usePendingInvite } from '@/features/invite/pending';
import { useNotificationTaps } from '@/features/notifications/useNotificationTaps';
import { startOfflineSync } from '@/features/offline/sync';
import { appStorage, initAppStorage } from '@/lib/appStorage';
import { configureAnalytics } from '@/lib/analytics';
import { initFirebase } from '@/lib/firebase';
import { setupNetworkListener } from '@/lib/network';
import { useAppearanceStore } from '@/stores/appearance';
import { useLockStore } from '@/stores/lock';
import { useSectionsStore } from '@/stores/sections';
import { useProfileStore } from '@/stores/profile';
import { CACHE_MAX_AGE, QUERY_CACHE_KEY, queryClient } from '@/lib/queryClient';
import { useSessionStore } from '@/stores/session';
import { ThemeRoot } from '@/theme/ThemeRoot';
import { useStackOptions } from '@/theme/useStackOptions';

function Gate() {
  const { t } = useTranslation();
  useAuthBootstrap();
  useNotificationTaps();
  useEffect(() => setupNetworkListener(), []);
  useEffect(() => initFirebase(), []);
  const ready = useSessionStore((s) => s.ready);
  const session = useSessionStore((s) => s.session);
  const membership = useMembership();
  const signedIn = !!session;
  const stackOptions = useStackOptions();
  const activeMemberId = useProfileStore((s) => s.activeMemberId);
  const me = membership.data;
  const isAdult = me?.role === 'admin' || me?.role === 'adult';
  const childMode = !!activeMemberId && activeMemberId !== me?.id;

  // Analítica: solo con el consentimiento de un adulto y nunca desde el perfil de un niño.
  useEffect(() => {
    configureAnalytics({ consent: !!me?.analytics_enabled && isAdult, childMode });
  }, [me?.analytics_enabled, isAdult, childMode]);

  // Con sesión: manda lo pendiente al volver la conexión, al abrir la app y al volver a primer plano.
  useEffect(() => (signedIn ? startOfflineSync(queryClient) : undefined), [signedIn]);

  if (!ready || (session && membership.isPending)) return <Loading />;

  if (session && membership.isError) {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-canvas px-6">
        <Text className="text-center text-base text-ink">{t('errors.generic')}</Text>
        <Button title={t('common.retry')} onPress={() => void membership.refetch()} />
        <Button title={t('common.signOut')} variant="secondary" onPress={() => void signOut()} />
      </View>
    );
  }

  const hasHousehold = !!membership.data;
  return (
    <>
      <LockGate signedIn={signedIn} />
      <Stack screenOptions={{ headerShown: false, ...stackOptions }}>
        <Stack.Screen name="index" />
        <Stack.Protected guard={!session}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={!!session && !hasHousehold}>
          <Stack.Screen name="(onboarding)" />
        </Stack.Protected>
        <Stack.Protected guard={!!session && hasHousehold}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [storageReady, setStorageReady] = useState(false);

  // El almacenamiento cifrado hay que abrirlo antes de mostrar nada: ahí viven la caché y la cola.
  useEffect(() => {
    void initAppStorage().finally(() => {
      // Gama y modo elegidos en este celular, antes de pintar nada.
      useAppearanceStore.getState().restore();
      usePendingInvite.getState().restore();
      useLockStore.getState().restore();
      useSectionsStore.getState().restore();
      setStorageReady(true);
    });
  }, []);

  const persister = useMemo(
    () =>
      storageReady
        ? createSyncStoragePersister({
            storage: appStorage,
            key: QUERY_CACHE_KEY,
            throttleTime: 1000,
          })
        : null,
    [storageReady],
  );

  if (!persister) {
    return (
      <ThemeRoot>
        <Loading />
      </ThemeRoot>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{ persister, maxAge: CACHE_MAX_AGE, buster: 'v1' }}
      >
        <ThemeRoot>
          <StatusBar style="auto" />
          <Gate />
        </ThemeRoot>
      </PersistQueryClientProvider>
    </GestureHandlerRootView>
  );
}
