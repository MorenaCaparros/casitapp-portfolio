import { useMutation } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { Loading } from '@/components/Loading';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { startRecoverySession, updatePassword } from '@/features/auth/api';
import { parseRecoveryLink } from '@/features/auth/recovery';
import { MIN_PASSWORD_LENGTH } from '@/features/auth/validation';
import { getErrorMessage } from '@/lib/errors';

type Session = 'pending' | 'ok' | 'failed';

/** Entrada del enlace del mail: abre la sesión de recuperación y deja elegir una contraseña nueva. */
export default function ResetPassword() {
  const { t } = useTranslation();
  const router = useRouter();
  const url = Linking.useLinkingURL();
  const link = useMemo(() => parseRecoveryLink(url), [url]);
  const [session, setSession] = useState<Session>('pending');
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);

  useEffect(() => {
    if (!link || link.kind === 'error') return;
    let active = true;
    startRecoverySession(link).then(
      () => active && setSession('ok'),
      () => active && setSession('failed'),
    );
    return () => {
      active = false;
    };
  }, [link]);

  const save = useMutation({
    mutationFn: () => updatePassword(password),
    onSuccess: () => router.replace('/'),
  });

  const invalid = (!!url && (!link || link.kind === 'error')) || session === 'failed';
  if (!url || (!invalid && session === 'pending')) return <Loading />;
  if (invalid) {
    return (
      <Screen className="justify-center">
        <Text className="text-base text-ink">{t('auth.resetInvalid')}</Text>
        <Button title={t('auth.forgotSend')} onPress={() => router.replace('/forgot')} />
      </Screen>
    );
  }

  function onSubmit() {
    if (password.length < MIN_PASSWORD_LENGTH) {
      setFieldError(t('auth.passwordTooShort'));
      return;
    }
    setFieldError(null);
    save.mutate();
  }

  return (
    <Screen className="justify-center">
      <Text className="text-3xl font-bold text-ink">{t('auth.resetTitle')}</Text>
      <TextField
        label={t('auth.newPassword')}
        value={password}
        onChangeText={setPassword}
        error={fieldError}
        hint={t('auth.passwordHint')}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        onSubmitEditing={onSubmit}
      />
      <ErrorText message={save.isError ? getErrorMessage(save.error, t) : null} />
      <Button title={t('auth.resetSave')} onPress={onSubmit} loading={save.isPending} />
    </Screen>
  );
}
