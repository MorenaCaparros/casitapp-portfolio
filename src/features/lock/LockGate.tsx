import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Modal, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { signOut } from '@/features/auth/api';
import { authenticate, isDeviceLockAvailable } from '@/features/lock/biometric';
import { useLockStore } from '@/stores/lock';
import { ThemeRoot } from '@/theme/ThemeRoot';

/** Cuánto puede estar la app en segundo plano antes de volver a pedir el desbloqueo. */
export const LOCK_AFTER_MS = 60_000;

/** Tapa la app hasta que se desbloquea con el celular. Sin sesión no bloquea nada. */
export function LockGate({ signedIn }: { signedIn: boolean }) {
  const { t } = useTranslation();
  const locked = useLockStore((s) => s.locked);
  const visible = signedIn && locked;
  const asking = useRef(false);

  // Sin sesión se destraba: entrar con la contraseña no tiene que pedir además el desbloqueo.
  useEffect(() => {
    if (!signedIn) useLockStore.getState().unlock();
  }, [signedIn]);

  useEffect(() => {
    let hiddenAt: number | null = null;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') hiddenAt = Date.now();
      if (state === 'active' && hiddenAt !== null) {
        if (Date.now() - hiddenAt >= LOCK_AFTER_MS) useLockStore.getState().lock();
        hiddenAt = null;
      }
    });
    return () => subscription.remove();
  }, []);

  const tryUnlock = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      // Si el celular ya no tiene ningún bloqueo no hay contra qué comprobar: no se deja a nadie afuera.
      if (!(await isDeviceLockAvailable()) || (await authenticate(t('lock.prompt'))))
        useLockStore.getState().unlock();
    } finally {
      asking.current = false;
    }
  }, [t]);

  useEffect(() => {
    if (visible) void tryUnlock();
  }, [visible, tryUnlock]);

  if (!visible) return null;

  return (
    <Modal visible animationType="none" onRequestClose={() => {}}>
      <ThemeRoot>
        <View className="flex-1 justify-center gap-4 bg-canvas px-6">
          <Text className="text-center text-4xl">🔒</Text>
          <Text className="text-center text-lg font-semibold text-ink">{t('lock.title')}</Text>
          <Button title={t('lock.unlock')} onPress={() => void tryUnlock()} />
          <Button title={t('common.signOut')} variant="ghost" onPress={() => void signOut()} />
        </View>
      </ThemeRoot>
    </Modal>
  );
}
