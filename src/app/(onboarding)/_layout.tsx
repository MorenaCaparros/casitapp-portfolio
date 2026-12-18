import { Stack } from 'expo-router';

import { useStackOptions } from '@/theme/useStackOptions';
import { useTranslation } from 'react-i18next';

export default function OnboardingLayout() {
  const stackOptions = useStackOptions();
  const { t } = useTranslation();
  return (
    <Stack screenOptions={stackOptions}>
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      <Stack.Screen name="create" options={{ title: t('createHousehold.title') }} />
      <Stack.Screen name="join" options={{ title: t('join.title') }} />
    </Stack>
  );
}
