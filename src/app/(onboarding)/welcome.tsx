import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { signOut } from '@/features/auth/api';

export default function Welcome() {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <Screen className="justify-center">
      <Text className="text-3xl font-bold text-ink">{t('onboarding.title')}</Text>
      <Text className="mb-2 text-base text-ink-soft">{t('onboarding.subtitle')}</Text>
      <Button title={t('onboarding.create')} onPress={() => router.push('/create')} />
      <Button
        title={t('onboarding.join')}
        variant="secondary"
        onPress={() => router.push('/join')}
      />
      <Button title={t('common.signOut')} variant="secondary" onPress={() => void signOut()} />
    </Screen>
  );
}
