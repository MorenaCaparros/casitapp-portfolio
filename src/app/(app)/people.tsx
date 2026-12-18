import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { ErrorText } from '@/components/ErrorText';
import { Loading } from '@/components/Loading';
import { Screen } from '@/components/Screen';
import { ToggleRow } from '@/components/ToggleRow';
import { updateMemberRole } from '@/features/household/api';
import { useActiveMember } from '@/features/household/hooks';
import { canManage } from '@/features/household/profiles';
import { getErrorMessage } from '@/lib/errors';

/** Personas del hogar y quién es administrador. Solo el administrador cambia roles. */
export default function People() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { me, members, active, isChildMode, isLoading } = useActiveMember();

  const change = useMutation({
    mutationFn: (input: { id: string; admin: boolean }) =>
      updateMemberRole(input.id, input.admin ? 'admin' : 'adult'),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['household-members'] }),
        queryClient.invalidateQueries({ queryKey: ['membership'] }),
      ]),
  });

  if (isLoading || !me) return <Loading />;
  if (!active || isChildMode || !canManage(active)) return <Redirect href="/home" />;

  const admins = members.filter((m) => m.role === 'admin');

  return (
    <Screen>
      <Text className="text-base text-ink-soft">{t('people.intro')}</Text>
      <ErrorText message={change.isError ? getErrorMessage(change.error, t) : null} />
      {members.map((member) => {
        // Solo los adultos con cuenta pueden ser administradores (los niños y los perfiles sin cuenta, no).
        const canBeAdmin =
          member.user_id !== null && (member.role === 'admin' || member.role === 'adult');
        const lastAdmin = member.role === 'admin' && admins.length <= 1;
        return (
          <View key={member.id} className="gap-1 rounded-2xl border border-line bg-card p-3">
            <View className="flex-row items-center gap-3">
              <Avatar member={member} size={40} />
              <View className="flex-1">
                <Text className="text-base font-semibold text-ink">
                  {member.display_name}
                  {member.id === me.id ? ` (${t('people.you')})` : ''}
                </Text>
                <Text className="text-sm text-ink-faint">{t(`roles.${member.role}`)}</Text>
              </View>
            </View>
            {canBeAdmin ? (
              <ToggleRow
                label={`${t('people.isAdmin')}: ${member.display_name}`}
                value={member.role === 'admin'}
                onChange={(on) => {
                  if (!on && lastAdmin) return;
                  change.mutate({ id: member.id, admin: on });
                }}
              />
            ) : null}
            {canBeAdmin && lastAdmin ? (
              <Text className="text-sm text-ink-faint">{t('people.lastAdmin')}</Text>
            ) : null}
          </View>
        );
      })}
    </Screen>
  );
}
