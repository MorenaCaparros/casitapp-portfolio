import { Redirect } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Choice } from '@/components/Choice';
import { ErrorText } from '@/components/ErrorText';
import { Screen } from '@/components/Screen';
import { createInvitation } from '@/features/household/api';
import { inviteLink } from '@/features/invite/link';
import { QrCode } from '@/features/invite/QrCode';
import { useActiveMember } from '@/features/household/hooks';
import { canManage } from '@/features/household/profiles';
import { getErrorMessage } from '@/lib/errors';

const NEW_PROFILE = 'new';

export default function Invite() {
  const { t, i18n } = useTranslation();
  const { household, members, active, isChildMode } = useActiveMember();
  const [role, setRole] = useState<'adult' | 'teen'>('adult');
  const [target, setTarget] = useState<string>(NEW_PROFILE);

  const create = useMutation({
    mutationFn: () =>
      createInvitation({
        householdId: household?.id as string,
        role,
        targetMemberId: role === 'teen' && target !== NEW_PROFILE ? target : undefined,
      }),
  });

  if (!active || isChildMode || !canManage(active)) return <Redirect href="/home" />;

  const claimable = members.filter((m) => m.role === 'teen' && m.user_id === null);
  const invitation = create.data;

  async function onShare() {
    if (!invitation) return;
    await Share.share({
      message: t('invite.shareMessage', {
        household: household?.name,
        code: invitation.code,
        link: inviteLink(invitation.code),
      }),
    });
  }

  return (
    <Screen>
      <Choice
        label={t('invite.role')}
        value={role}
        onChange={(value) => {
          setRole(value);
          create.reset();
        }}
        options={[
          { value: 'adult', label: t('roles.adult') },
          { value: 'teen', label: t('roles.teen') },
        ]}
      />
      {role === 'teen' && claimable.length > 0 ? (
        <Choice
          label={t('invite.claimProfile')}
          value={target}
          onChange={(value) => {
            setTarget(value);
            create.reset();
          }}
          options={[
            { value: NEW_PROFILE, label: t('invite.newProfile') },
            ...claimable.map((m) => ({ value: m.id, label: m.display_name })),
          ]}
        />
      ) : null}

      <ErrorText message={create.isError ? getErrorMessage(create.error, t) : null} />

      {invitation ? (
        <View className="items-center gap-4 rounded-3xl border border-line bg-card p-5">
          <Text className="text-sm text-ink-soft">{t('invite.scan')}</Text>
          <QrCode value={inviteLink(invitation.code)} label={t('invite.qrLabel')} />
          <View className="items-center gap-1">
            <Text className="text-sm text-ink-soft">{t('invite.codeLabel')}</Text>
            <Text selectable className="text-3xl font-bold tracking-widest text-brand-ink">
              {invitation.code}
            </Text>
          </View>
          <Text selectable className="text-center text-xs text-ink-faint">
            {inviteLink(invitation.code)}
          </Text>
          <Text className="text-center text-sm text-ink-soft">
            {t('invite.validUntil', {
              date: new Date(invitation.expires_at).toLocaleDateString(i18n.language),
            })}
          </Text>
        </View>
      ) : null}

      {invitation ? (
        <Button title={t('invite.share')} onPress={() => void onShare()} />
      ) : (
        <Button
          title={t('invite.create')}
          onPress={() => create.mutate()}
          loading={create.isPending}
        />
      )}
    </Screen>
  );
}
