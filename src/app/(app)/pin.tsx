import { Redirect, useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { setPin } from '@/features/household/api';
import { useActiveMember } from '@/features/household/hooks';
import { isValidPin } from '@/features/household/pin';
import { getErrorMessage } from '@/lib/errors';

export default function PinScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { me, isChildMode } = useActiveMember();
  const [pin, setPinValue] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () => setPin(pin),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['has-pin'] });
      router.back();
    },
  });

  if (!me || isChildMode || (me.role !== 'admin' && me.role !== 'adult')) {
    return <Redirect href="/home" />;
  }

  function onSubmit() {
    if (!isValidPin(pin)) return setError(t('pin.invalid'));
    if (pin !== confirm) return setError(t('pin.mismatch'));
    setError(null);
    save.mutate();
  }

  return (
    <Screen>
      <Text className="text-base text-ink-soft">{t('pin.description')}</Text>
      <TextField
        label={t('pin.pin')}
        value={pin}
        onChangeText={(v) => setPinValue(v.replace(/\D/g, ''))}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={6}
      />
      <TextField
        label={t('pin.confirm')}
        value={confirm}
        onChangeText={(v) => setConfirm(v.replace(/\D/g, ''))}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={6}
        onSubmitEditing={onSubmit}
      />
      <ErrorText message={error ?? (save.isError ? getErrorMessage(save.error, t) : null)} />
      <Button title={t('pin.save')} onPress={onSubmit} loading={save.isPending} />
    </Screen>
  );
}
