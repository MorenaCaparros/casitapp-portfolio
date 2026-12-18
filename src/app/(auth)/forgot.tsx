import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { requestPasswordReset } from '@/features/auth/api';
import { getErrorMessage } from '@/lib/errors';

export default function Forgot() {
  const { t } = useTranslation();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const send = useMutation({ mutationFn: () => requestPasswordReset(email) });

  function onSubmit() {
    if (!email.includes('@')) {
      setError(t('errors.invalidEmail'));
      return;
    }
    setError(null);
    send.mutate();
  }

  return (
    <Screen className="justify-center">
      <Text className="text-3xl font-bold text-ink">{t('auth.forgotTitle')}</Text>
      <Text className="text-base text-ink-soft">{t('auth.forgotIntro')}</Text>
      <TextField
        label={t('auth.email')}
        value={email}
        onChangeText={setEmail}
        error={error}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
        onSubmitEditing={onSubmit}
      />
      <ErrorText message={send.isError ? getErrorMessage(send.error, t) : null} />
      {send.isSuccess ? (
        <Text className="rounded-xl bg-brand-soft px-4 py-3 text-sm text-brand-ink">
          {t('auth.forgotSent')}
        </Text>
      ) : null}
      <Button title={t('auth.forgotSend')} onPress={onSubmit} loading={send.isPending} />
      <Button
        title={t('common.back')}
        variant="secondary"
        onPress={() => router.replace('/login')}
      />
    </Screen>
  );
}
