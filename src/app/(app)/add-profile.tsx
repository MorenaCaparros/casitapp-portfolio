import { Redirect, useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Choice } from '@/components/Choice';
import { ErrorText } from '@/components/ErrorText';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { addProfile } from '@/features/household/api';
import { useActiveMember } from '@/features/household/hooks';
import { canManage, PROFILE_COLORS } from '@/features/household/profiles';
import { getErrorMessage } from '@/lib/errors';

export default function AddProfile() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { household, active, isChildMode } = useActiveMember();
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<'child' | 'teen'>('child');
  const [color, setColor] = useState<string>(PROFILE_COLORS[0]);
  const [nameError, setNameError] = useState<string | undefined>();

  const add = useMutation({
    mutationFn: () =>
      addProfile({ householdId: household?.id as string, displayName, role, color }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['household-members'] });
      router.back();
    },
  });

  if (!active || isChildMode || !canManage(active)) return <Redirect href="/home" />;

  function onSubmit() {
    if (!displayName.trim()) {
      setNameError(t('errors.required'));
      return;
    }
    setNameError(undefined);
    add.mutate();
  }

  return (
    <Screen>
      <Text className="text-base text-ink-soft">{t('addProfile.description')}</Text>
      <TextField
        label={t('addProfile.name')}
        value={displayName}
        onChangeText={setDisplayName}
        error={nameError}
        maxLength={40}
      />
      <Choice
        label={t('addProfile.kind')}
        value={role}
        onChange={setRole}
        options={[
          { value: 'child', label: t('roles.child') },
          { value: 'teen', label: t('roles.teen') },
        ]}
      />
      <View className="gap-2">
        <Text className="text-sm font-medium text-ink">{t('addProfile.color')}</Text>
        <View className="flex-row flex-wrap gap-3">
          {PROFILE_COLORS.map((c) => (
            <Pressable
              key={c}
              accessibilityRole="radio"
              accessibilityLabel={c}
              accessibilityState={{ selected: c === color }}
              onPress={() => setColor(c)}
              style={{ backgroundColor: c }}
              className={`h-11 w-11 rounded-full ${c === color ? 'border-4 border-ink' : ''}`}
            />
          ))}
        </View>
      </View>
      <ErrorText message={add.isError ? getErrorMessage(add.error, t) : null} />
      <Button title={t('addProfile.submit')} onPress={onSubmit} loading={add.isPending} />
    </Screen>
  );
}
