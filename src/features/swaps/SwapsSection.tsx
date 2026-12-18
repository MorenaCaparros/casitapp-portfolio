import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { fetchPendingSwaps, respondSwap } from '@/features/swaps/api';
import { getErrorMessage } from '@/lib/errors';

/** Intercambios pendientes que me proponen (o que propuse) en la semana. */
export function SwapsSection({
  weekId,
  memberId,
  accountMemberId,
}: {
  weekId: string;
  memberId: string;
  /** Mi perfil (la cuenta): lo que propuse yo no lo puedo aceptar, solo retirar. */
  accountMemberId?: string;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const swaps = useQuery({ queryKey: ['swaps', weekId], queryFn: () => fetchPendingSwaps(weekId) });

  const answer = useMutation({
    mutationFn: (input: { id: string; accept: boolean }) => respondSwap(input.id, input.accept),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['swaps'] }),
        queryClient.invalidateQueries({ queryKey: ['assignments'] }),
      ]),
  });

  const mine = (swaps.data ?? []).filter(
    (s) => s.to?.member_id === memberId || s.from?.member_id === memberId,
  );
  if (mine.length === 0) return null;

  const label = (side: { tasks: { name: string } | null } | null) => side?.tasks?.name ?? '';

  return (
    <View className="gap-2">
      <Text className="text-base font-semibold text-ink">{t('swaps.pendingTitle')}</Text>
      <ErrorText message={answer.isError ? getErrorMessage(answer.error, t) : null} />
      {mine.map((swap) => {
        const proposedByMe = !!accountMemberId && swap.proposed_by === accountMemberId;
        const incoming = swap.to?.member_id === memberId && !proposedByMe;
        return (
          <View key={swap.id} className="gap-2 rounded-2xl bg-brand-soft p-3">
            <Text className="text-sm text-brand-ink">
              {incoming
                ? t('swaps.incoming', {
                    name: swap.from?.members?.display_name,
                    theirs: label(swap.from),
                    mine: label(swap.to),
                  })
                : t('swaps.outgoing', {
                    name: swap.to?.members?.display_name,
                    mine: label(swap.from),
                    theirs: label(swap.to),
                  })}
            </Text>
            {incoming ? (
              <View className="flex-row gap-2">
                <View className="flex-1">
                  <Button
                    title={t('swaps.accept')}
                    onPress={() => answer.mutate({ id: swap.id, accept: true })}
                    loading={answer.isPending}
                  />
                </View>
                <View className="flex-1">
                  <Button
                    title={t('swaps.reject')}
                    variant="secondary"
                    onPress={() => answer.mutate({ id: swap.id, accept: false })}
                    loading={answer.isPending}
                  />
                </View>
              </View>
            ) : null}
            {proposedByMe ? (
              <Button
                title={t('swaps.cancel')}
                variant="secondary"
                onPress={() => answer.mutate({ id: swap.id, accept: false })}
                loading={answer.isPending}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
