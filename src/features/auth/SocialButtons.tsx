import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Platform, Text, useColorScheme, View } from 'react-native';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import {
  fetchProviders,
  loadAppleAuth,
  signInWithApple,
  signInWithGoogle,
} from '@/features/auth/social';
import { getErrorMessage } from '@/lib/errors';

/** "Continuar con Google / Apple". Si no hay ninguno activado, no se muestra nada. */
export function SocialButtons() {
  const { t } = useTranslation();
  const scheme = useColorScheme();
  const providers = useQuery({ queryKey: ['auth-providers'], queryFn: fetchProviders });
  const enter = useMutation({
    mutationFn: (provider: 'google' | 'apple') =>
      provider === 'google' ? signInWithGoogle() : signInWithApple(),
  });

  const google = Platform.OS !== 'web' && !!providers.data?.google;
  const apple = providers.data?.apple ? loadAppleAuth() : null;
  if (!google && !apple) return null;

  return (
    <View className="gap-3">
      <Text className="text-center text-sm text-ink-faint">{t('auth.or')}</Text>
      <ErrorText message={enter.isError ? getErrorMessage(enter.error, t) : null} />
      {apple ? (
        // El botón oficial: Apple exige su propio diseño.
        <apple.AppleAuthenticationButton
          buttonType={apple.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={
            scheme === 'dark'
              ? apple.AppleAuthenticationButtonStyle.WHITE
              : apple.AppleAuthenticationButtonStyle.BLACK
          }
          cornerRadius={16}
          style={{ height: 48 }}
          onPress={() => enter.mutate('apple')}
        />
      ) : null}
      {google ? (
        <Button
          title={t('auth.google')}
          variant="secondary"
          loading={enter.isPending && enter.variables === 'google'}
          onPress={() => enter.mutate('google')}
        />
      ) : null}
    </View>
  );
}
