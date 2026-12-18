import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { Button } from '@/components/Button';
import { Choice } from '@/components/Choice';
import { ErrorText } from '@/components/ErrorText';
import { Screen } from '@/components/Screen';
import { ToggleRow } from '@/components/ToggleRow';
import { TextField } from '@/components/TextField';
import { createHousehold, type HouseholdTemplate } from '@/features/household/api';
import { getErrorMessage } from '@/lib/errors';

const DEFAULT_TIMEZONE = 'America/Argentina/Buenos_Aires';

function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TIMEZONE;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

export default function CreateHousehold() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [withDefaults, setWithDefaults] = useState(true);
  const [template, setTemplate] = useState<HouseholdTemplate>('family_young_kids');
  const [errors, setErrors] = useState<{ name?: string; displayName?: string }>({});

  const create = useMutation({
    mutationFn: () =>
      createHousehold({ name, template, timezone: deviceTimezone(), displayName, withDefaults }),
    // Al tener hogar, la navegación pasa sola a la pantalla principal.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['membership'] }),
  });

  function onSubmit() {
    const next = {
      name: name.trim() ? undefined : t('errors.required'),
      displayName: displayName.trim() ? undefined : t('errors.required'),
    };
    setErrors(next);
    if (!next.name && !next.displayName) create.mutate();
  }

  return (
    <Screen>
      <TextField
        label={t('createHousehold.name')}
        placeholder={t('createHousehold.namePlaceholder')}
        value={name}
        onChangeText={setName}
        error={errors.name}
        maxLength={80}
      />
      <TextField
        label={t('createHousehold.yourName')}
        value={displayName}
        onChangeText={setDisplayName}
        error={errors.displayName}
        autoComplete="name"
        maxLength={40}
      />
      <Choice
        label={t('createHousehold.template')}
        value={template}
        onChange={setTemplate}
        options={(['couple', 'family_young_kids', 'family_teens'] as const).map((value) => ({
          value,
          label: t(`createHousehold.templates.${value}`),
        }))}
      />
      <ToggleRow
        label={t('createHousehold.withDefaults')}
        value={withDefaults}
        onChange={setWithDefaults}
      />
      <Text className="text-sm text-ink-soft">{t('createHousehold.withDefaultsHint')}</Text>
      <ErrorText message={create.isError ? getErrorMessage(create.error, t) : null} />
      <Button title={t('createHousehold.submit')} onPress={onSubmit} loading={create.isPending} />
    </Screen>
  );
}
