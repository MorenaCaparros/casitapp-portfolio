import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text } from 'react-native';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { signIn, signUp } from '@/features/auth/api';
import { SocialButtons } from '@/features/auth/SocialButtons';
import { validateCredentials } from '@/features/auth/validation';
import { getErrorMessage } from '@/lib/errors';
import { openPage, PRIVACY_URL } from '@/lib/links';

export default function Login() {
  const { t } = useTranslation();
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [notice, setNotice] = useState<string | null>(null);

  const submit = useMutation({
    mutationFn: async () => {
      if (mode === 'login') {
        await signIn(email, password);
        return 'done' as const;
      }
      const { session } = await signUp(email, password);
      return session ? ('done' as const) : ('confirm' as const);
    },
    onSuccess: (result) => {
      if (result === 'confirm') setNotice(t('auth.checkEmail'));
    },
  });

  function onSubmit() {
    const found = validateCredentials(mode, email, password);
    setFieldErrors({
      email: found.email ? t('errors.invalidEmail') : undefined,
      password:
        found.password === 'required'
          ? t('errors.required')
          : found.password
            ? t('auth.passwordTooShort')
            : undefined,
    });
    setNotice(null);
    if (Object.keys(found).length === 0) submit.mutate();
  }

  return (
    <Screen className="justify-center">
      <Text className="text-3xl font-bold text-ink">{t('auth.title')}</Text>
      <Text className="mb-2 text-base text-ink-soft">{t('auth.subtitle')}</Text>

      <TextField
        label={t('auth.email')}
        value={email}
        onChangeText={setEmail}
        error={fieldErrors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
      />
      <TextField
        label={t('auth.password')}
        value={password}
        onChangeText={setPassword}
        error={fieldErrors.password}
        hint={mode === 'register' ? t('auth.passwordHint') : undefined}
        secureTextEntry
        autoCapitalize="none"
        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        onSubmitEditing={onSubmit}
      />

      <ErrorText message={submit.isError ? getErrorMessage(submit.error, t) : null} />
      {notice ? (
        <Text className="rounded-xl bg-brand-soft px-4 py-3 text-sm text-brand-ink">{notice}</Text>
      ) : null}

      <Button
        title={mode === 'login' ? t('auth.signIn') : t('auth.signUp')}
        onPress={onSubmit}
        loading={submit.isPending}
      />
      <SocialButtons />
      <Pressable
        accessibilityRole="link"
        onPress={() => openPage(PRIVACY_URL)}
        className="min-h-12 items-center justify-center"
      >
        <Text className="text-sm text-ink-faint underline">{t('auth.privacy')}</Text>
      </Pressable>
      {mode === 'login' ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/forgot')}
          className="min-h-12 items-center justify-center"
        >
          <Text className="text-base text-brand-ink">{t('auth.forgot')}</Text>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setMode(mode === 'login' ? 'register' : 'login');
          setFieldErrors({});
          setNotice(null);
          submit.reset();
        }}
        className="min-h-12 items-center justify-center"
      >
        <Text className="text-base text-brand-ink">
          {mode === 'login' ? t('auth.toRegister') : t('auth.toLogin')}
        </Text>
      </Pressable>
    </Screen>
  );
}
