import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { ErrorText } from '@/components/ErrorText';
import { Loading } from '@/components/Loading';
import { Screen } from '@/components/Screen';
import { useActiveMember } from '@/features/household/hooks';
import { proposeSwap } from '@/features/swaps/api';
import { swapCandidates } from '@/features/swaps/model';
import { useCurrentWeek, useWeekAssignments } from '@/features/week/hooks';
import { getErrorMessage } from '@/lib/errors';

export default function Swap() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { household, members, isLoading } = useActiveMember();
  const week = useCurrentWeek(household?.id);
  const assignments = useWeekAssignments(week.data?.id);
  const [sent, setSent] = useState(false);

  const propose = useMutation({
    mutationFn: (toId: string) => proposeSwap(id, toId),
    onSuccess: async () => {
      setSent(true);
      await queryClient.invalidateQueries({ queryKey: ['swaps'] });
      setTimeout(() => router.back(), 900);
    },
  });

  if (isLoading || week.isPending || assignments.isPending) return <Loading />;

  const from = assignments.data?.find((a) => a.id === id);
  const candidates = swapCandidates(assignments.data ?? [], id);

  return (
    <Screen>
      <Text className="text-base text-ink-soft">
        {t('swaps.intro', { task: from?.tasks?.name ?? '' })}
      </Text>
      <ErrorText message={propose.isError ? getErrorMessage(propose.error, t) : null} />
      {sent ? (
        <Text className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success-ink">
          {t('swaps.sent')}
        </Text>
      ) : null}
      {candidates.length === 0 ? (
        <Text className="text-base text-ink-soft">{t('swaps.none')}</Text>
      ) : null}
      <View className="gap-2">
        {candidates.map((a) => {
          const owner = members.find((m) => m.id === a.member_id);
          return (
            <Pressable
              key={a.id}
              accessibilityRole="button"
              accessibilityLabel={`${owner?.display_name ?? ''}: ${a.tasks?.name ?? ''}`}
              disabled={propose.isPending || sent}
              onPress={() => propose.mutate(a.id)}
              className="min-h-14 flex-row items-center gap-3 rounded-2xl border border-line p-3 active:bg-muted"
            >
              {owner ? <Avatar member={owner} size={36} /> : null}
              <View className="flex-1">
                <Text className="text-base font-medium text-ink">
                  {a.tasks?.icon ? `${a.tasks.icon} ` : ''}
                  {a.tasks?.name}
                </Text>
                <Text className="text-sm text-ink-faint">
                  {owner?.display_name} · {a.quota}×
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}
