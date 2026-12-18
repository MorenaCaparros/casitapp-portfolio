import { useMutation, useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { Loading } from '@/components/Loading';
import { Screen } from '@/components/Screen';
import { ToggleRow } from '@/components/ToggleRow';
import { signOut } from '@/features/auth/api';
import { useActiveMember } from '@/features/household/hooks';
import { authenticate, isDeviceLockAvailable } from '@/features/lock/biometric';
import {
  disablePush,
  enablePush,
  isPushEnabled,
  type PushStatus,
} from '@/features/notifications/push';
import { deleteMyAccount, setMyAnalytics } from '@/features/settings/api';
import { AppearanceSection } from '@/features/settings/AppearanceSection';
import { getErrorMessage } from '@/lib/errors';
import { DELETE_ACCOUNT_URL, openPage, PRIVACY_URL } from '@/lib/links';
import { actionQueue } from '@/lib/actions';
import { supabase } from '@/lib/supabase';
import { useLockStore } from '@/stores/lock';

export default function Settings() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { me, isChildMode, isLoading } = useActiveMember();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [pushOn, setPushOn] = useState(isPushEnabled());
  const [pushNotice, setPushNotice] = useState<PushStatus | null>(null);

  const lockOn = useLockStore((s) => s.enabled);
  const [lockAvailable, setLockAvailable] = useState(false);
  useEffect(() => {
    void isDeviceLockAvailable().then(setLockAvailable);
  }, []);

  // Para prenderlo o apagarlo hay que pasar el desbloqueo: nadie lo cambia con el celular prestado.
  async function onToggleLock(enabled: boolean) {
    if (await authenticate(t('lock.prompt'))) useLockStore.getState().setEnabled(enabled);
  }

  async function onTogglePush(enabled: boolean) {
    if (!enabled) {
      await disablePush();
      setPushOn(false);
      setPushNotice(null);
      return;
    }
    const status = await enablePush();
    setPushOn(status === 'registered');
    setPushNotice(status === 'registered' ? null : status);
  }

  const analytics = useMutation({
    mutationFn: (enabled: boolean) => setMyAnalytics(enabled),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['membership'] }),
  });

  const remove = useMutation({
    mutationFn: async () => {
      await deleteMyAccount();
      // Nada de esa cuenta queda en el celular: acciones sin mandar y avisos.
      actionQueue.clearAll();
      await disablePush();
      // El usuario ya no existe: el cierre remoto puede fallar, el local siempre limpia la sesión del celular.
      await supabase.auth.signOut({ scope: 'local' });
    },
  });

  if (isLoading || !me) return <Loading />;
  // Ajustes de cuenta: nunca desde el perfil de un niño.
  if (isChildMode) return <Redirect href="/home" />;

  const isAdult = me.role === 'admin' || me.role === 'adult';

  return (
    <Screen>
      <AppearanceSection />

      <View className="gap-2">
        <Text className="text-lg font-semibold text-ink">{t('settings.notifications')}</Text>
        <ToggleRow
          label={t('settings.push')}
          value={pushOn}
          onChange={(on) => void onTogglePush(on)}
        />
        <Text className="text-sm text-ink-faint">{t('settings.pushHint')}</Text>
        {pushNotice ? (
          <Text className="text-sm text-warn-ink">
            {pushNotice === 'denied' ? t('settings.pushDenied') : t('settings.pushUnavailable')}
          </Text>
        ) : null}
      </View>

      {lockAvailable ? (
        <View className="gap-2">
          <Text className="text-lg font-semibold text-ink">{t('settings.security')}</Text>
          <ToggleRow
            label={t('settings.lock')}
            value={lockOn}
            onChange={(on) => void onToggleLock(on)}
          />
          <Text className="text-sm text-ink-faint">{t('settings.lockHint')}</Text>
        </View>
      ) : null}

      {isAdult ? (
        <View className="gap-2">
          <Text className="text-lg font-semibold text-ink">{t('settings.privacy')}</Text>
          <ToggleRow
            label={t('settings.analytics')}
            value={me.analytics_enabled}
            onChange={(enabled) => analytics.mutate(enabled)}
          />
          <Text className="text-sm text-ink-faint">{t('settings.analyticsHint')}</Text>
          <ErrorText message={analytics.isError ? getErrorMessage(analytics.error, t) : null} />
        </View>
      ) : null}

      <View className="gap-1">
        <Button
          title={t('settings.privacyPolicy')}
          variant="ghost"
          onPress={() => openPage(PRIVACY_URL)}
        />
        <Button
          title={t('settings.deleteHelp')}
          variant="ghost"
          onPress={() => openPage(DELETE_ACCOUNT_URL)}
        />
      </View>

      <View className="gap-2">
        <Text className="text-lg font-semibold text-ink">{t('settings.account')}</Text>
        <Button title={t('common.signOut')} variant="secondary" onPress={() => void signOut()} />

        {confirmingDelete ? (
          <View className="gap-3 rounded-2xl bg-danger-soft p-4">
            <Text className="text-base font-semibold text-danger-ink">
              {t('settings.deleteTitle')}
            </Text>
            <Text className="text-sm text-danger-ink">{t('settings.deleteWarning')}</Text>
            <ErrorText message={remove.isError ? getErrorMessage(remove.error, t) : null} />
            <Button
              title={t('settings.deleteConfirm')}
              variant="danger"
              onPress={() => remove.mutate()}
              loading={remove.isPending}
            />
            <Button
              title={t('common.cancel')}
              variant="secondary"
              onPress={() => {
                setConfirmingDelete(false);
                remove.reset();
              }}
            />
          </View>
        ) : (
          <Button
            title={t('settings.delete')}
            variant="secondary"
            onPress={() => setConfirmingDelete(true)}
          />
        )}
      </View>

      <Text className="text-center text-xs text-ink-faint">
        {t('settings.version', { version: Constants.expoConfig?.version ?? '1.0.0' })}
      </Text>
    </Screen>
  );
}
