import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { ErrorText } from '@/components/ErrorText';
import { Loading } from '@/components/Loading';
import { Screen } from '@/components/Screen';
import { ToggleRow } from '@/components/ToggleRow';
import { addValidator, fetchValidators, removeValidator } from '@/features/household/api';
import { useActiveMember } from '@/features/household/hooks';
import { canManage } from '@/features/household/profiles';
import { isValidator, validatorCandidates } from '@/features/household/validators';
import { getErrorMessage } from '@/lib/errors';

export default function Validators() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { household, members, active, isChildMode, isLoading } = useActiveMember();
  const links = useQuery({
    queryKey: ['validators', household?.id],
    queryFn: () => fetchValidators(household?.id as string),
    enabled: !!household?.id,
  });

  const toggle = useMutation({
    mutationFn: (input: { memberId: string; validatorId: string; on: boolean }) =>
      input.on
        ? addValidator(input.memberId, input.validatorId)
        : removeValidator(input.memberId, input.validatorId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['validators'] }),
  });

  if (isLoading || links.isPending) return <Loading />;
  if (!active || isChildMode || !canManage(active)) return <Redirect href="/home" />;

  return (
    <Screen>
      <Text className="text-base text-ink-soft">{t('validators.intro')}</Text>
      <ErrorText message={toggle.isError ? getErrorMessage(toggle.error, t) : null} />
      {members.map((member) => {
        const candidates = validatorCandidates(members, member);
        const anyone = candidates.some((c) => isValidator(links.data ?? [], member.id, c.id));
        return (
          <View key={member.id} className="gap-1 rounded-2xl border border-line p-3">
            <View className="flex-row items-center gap-3">
              <Avatar member={member} size={36} />
              <Text className="flex-1 text-base font-semibold text-ink">{member.display_name}</Text>
            </View>
            {candidates.length === 0 ? (
              <Text className="text-sm text-ink-faint">{t('validators.noCandidates')}</Text>
            ) : (
              <>
                <Text className="text-sm text-ink-faint">{t('validators.reviewedBy')}</Text>
                {candidates.map((candidate) => (
                  <ToggleRow
                    key={candidate.id}
                    label={`${candidate.display_name} (${member.display_name})`}
                    value={isValidator(links.data ?? [], member.id, candidate.id)}
                    onChange={(on) =>
                      toggle.mutate({ memberId: member.id, validatorId: candidate.id, on })
                    }
                  />
                ))}
                {!anyone ? (
                  <Text className="text-sm text-warn-ink">{t('validators.none')}</Text>
                ) : null}
              </>
            )}
          </View>
        );
      })}
    </Screen>
  );
}
