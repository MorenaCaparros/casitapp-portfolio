import { Stack } from 'expo-router';

import { useStackOptions } from '@/theme/useStackOptions';
import { useTranslation } from 'react-i18next';

export default function AppLayout() {
  const stackOptions = useStackOptions();
  const { t } = useTranslation();
  return (
    <Stack screenOptions={stackOptions}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="invite" options={{ title: t('invite.title') }} />
      <Stack.Screen name="add-profile" options={{ title: t('addProfile.title') }} />
      <Stack.Screen name="profiles" options={{ title: t('profiles.title') }} />
      <Stack.Screen name="pin" options={{ title: t('pin.title') }} />
      <Stack.Screen name="tasks" options={{ title: t('tasks.title') }} />
      <Stack.Screen name="task-edit" options={{ title: t('tasks.editTitle') }} />
      <Stack.Screen name="validators" options={{ title: t('validators.title') }} />
      <Stack.Screen name="rewards" options={{ title: t('rewards.title') }} />
      <Stack.Screen name="rewards-admin" options={{ title: t('hogar.rewards') }} />
      <Stack.Screen name="rules" options={{ title: t('hogar.rules') }} />
      <Stack.Screen name="people" options={{ title: t('hogar.people') }} />
      <Stack.Screen name="reward-edit" options={{ title: t('rewards.editTitle') }} />
      <Stack.Screen name="vouchers" options={{ title: t('vouchers.title') }} />
      <Stack.Screen name="swap" options={{ title: t('swaps.title') }} />
      <Stack.Screen name="settings" options={{ title: t('settings.title') }} />
      <Stack.Screen name="review" options={{ title: t('reviews.pendingTitle') }} />
    </Stack>
  );
}
