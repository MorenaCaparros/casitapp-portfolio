import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { acceptInvitation } from '@/features/household/api';
import { usePendingInvite } from '@/features/invite/pending';
import { getErrorMessage } from '@/lib/errors';

export default function JoinHousehold() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pendingCode = usePendingInvite((s) => s.code);
  const [code, setCode] = useState(pendingCode ?? '');
  const [displayName, setDisplayName] = useState('');
  const [errors, setErrors] = useState<{ code?: string; displayName?: string }>({});

  const join = useMutation({
    mutationFn: () => acceptInvitation({ code: code.trim().toUpperCase(), displayName }),
    onSuccess: () => {
      usePendingInvite.getState().set(null);
      return queryClient.invalidateQueries({ queryKey: ['membership'] });
    },
  });

  function onSubmit() {
    const next = {
      code: code.trim() ? undefined : t('errors.required'),
      displayName: displayName.trim() ? undefined : t('errors.required'),
    };
    setErrors(next);
    if (!next.code && !next.displayName) join.mutate();
  }

  return (
    <Screen>
      {pendingCode ? (
        <Text className="rounded-2xl bg-brand-soft px-4 py-3 text-sm text-brand-ink">
          {t('join.fromLink')}
        </Text>
      ) : null}
      <TextField
        label={t('join.code')}
        placeholder={t('join.codePlaceholder')}
        value={code}
        onChangeText={setCode}
        error={errors.code}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={20}
      />
      <TextField
        label={t('join.yourName')}
        value={displayName}
        onChangeText={setDisplayName}
        error={errors.displayName}
        autoComplete="name"
        maxLength={40}
      />
      <ErrorText message={join.isError ? getErrorMessage(join.error, t) : null} />
      <Button title={t('join.submit')} onPress={onSubmit} loading={join.isPending} />
    </Screen>
  );
}
