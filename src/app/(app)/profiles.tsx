import { useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { Loading } from '@/components/Loading';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { verifyPin } from '@/features/household/api';
import { useActiveMember, useHasPin } from '@/features/household/hooks';
import { isValidPin } from '@/features/household/pin';
import { switchableProfiles } from '@/features/household/profiles';
import { getErrorMessage } from '@/lib/errors';
import { useProfileStore } from '@/stores/profile';

export default function Profiles() {
  const { t } = useTranslation();
  const router = useRouter();
  const { me, members, isChildMode, isLoading } = useActiveMember();
  const hasPin = useHasPin();
  const setActiveMemberId = useProfileStore((s) => s.setActiveMemberId);
  const [needsPin, setNeedsPin] = useState(false);
  const [pin, setPin] = useState('');
  const [wrongPin, setWrongPin] = useState(false);

  const verify = useMutation({
    mutationFn: () => verifyPin(me?.id as string, pin),
    onSuccess: (ok) => {
      if (ok) {
        setActiveMemberId(null);
        router.replace('/home');
      } else {
        setWrongPin(true);
        setPin('');
      }
    },
  });

  if (isLoading || !me || hasPin.isPending) return <Loading />;

  const profiles = switchableProfiles(members, me);

  function choose(memberId: string) {
    if (memberId === me?.id) {
      if (!isChildMode) return router.back();
      return setNeedsPin(true);
    }
    if (isChildMode) return; // Entre perfiles de niños se pasa siempre por un adulto.
    if (!hasPin.data) return setNeedsPin(true);
    setActiveMemberId(memberId);
    router.replace('/home');
  }

  // Sin PIN no se puede entrar al modo niño: los chicos no podrían volver a salir solos... ni nadie impedirlo.
  const mustCreatePin = needsPin && !isChildMode && !hasPin.data;

  return (
    <Screen>
      {mustCreatePin ? (
        <View className="gap-3 rounded-xl bg-warn-soft p-4">
          <Text className="text-base text-warn-ink">{t('profiles.needPin')}</Text>
          <Button title={t('profiles.createPin')} onPress={() => router.push('/pin')} />
        </View>
      ) : null}

      {needsPin && isChildMode ? (
        <View className="gap-3">
          <Text className="text-base text-ink">{t('profiles.enterPin')}</Text>
          <TextField
            label={t('pin.pin')}
            value={pin}
            onChangeText={(v) => {
              setPin(v.replace(/\D/g, ''));
              setWrongPin(false);
            }}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            autoFocus
            onSubmitEditing={() => isValidPin(pin) && verify.mutate()}
          />
          <ErrorText
            message={
              wrongPin
                ? t('profiles.wrongPin')
                : verify.isError
                  ? getErrorMessage(verify.error, t)
                  : null
            }
          />
          <Button
            title={t('profiles.confirm')}
            onPress={() => verify.mutate()}
            loading={verify.isPending}
            disabled={!isValidPin(pin)}
          />
        </View>
      ) : (
        <View className="gap-3">
          {profiles.map((member) => (
            <Pressable
              key={member.id}
              accessibilityRole="button"
              accessibilityLabel={member.display_name}
              onPress={() => choose(member.id)}
              className="min-h-16 flex-row items-center gap-4 rounded-2xl border border-line p-3 active:bg-muted"
            >
              <Avatar member={member} size={48} />
              <View className="flex-1">
                <Text className="text-lg font-semibold text-ink">{member.display_name}</Text>
                <Text className="text-sm text-ink-faint">
                  {member.id === me.id ? t('profiles.mine') : t(`roles.${member.role}`)}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}
