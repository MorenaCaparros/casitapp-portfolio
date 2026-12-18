import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { REWARD_CATEGORIES, filterItems, usedCategories } from '@/features/categories/categories';
import { SearchToggle } from '@/features/categories/SearchToggle';
import { ErrorText } from '@/components/ErrorText';
import { Loading } from '@/components/Loading';
import { Section } from '@/components/Section';
import { useActiveMember } from '@/features/household/hooks';
import { balanceOf } from '@/features/household/profiles';
import { useRewardAvailability, useRewards } from '@/features/rewards/hooks';
import { audienceAllows, groupByPeriod, lockText, missingPoints } from '@/features/rewards/model';
import { submitAction } from '@/lib/actions';
import { getErrorMessage } from '@/lib/errors';

/** Recompensas que se pueden pedir. Crear o editar el catálogo vive en Hogar → Recompensas del hogar. */
export function RewardsCatalog() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { household, members, active, isLoading } = useActiveMember();
  const rewards = useRewards(household?.id, false);
  const availability = useRewardAvailability(active?.id);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const request = useMutation({
    mutationFn: (rewardId: string) =>
      submitAction('request_voucher', { rewardId, memberId: active?.id as string }),
    onSuccess: async (result) => {
      setNotice(result === 'queued' ? t('offline.queuedNotice') : t('rewards.requested'));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['vouchers'] }),
        queryClient.invalidateQueries({ queryKey: ['reward-availability'] }),
      ]);
    },
    onError: () => queryClient.invalidateQueries({ queryKey: ['reward-availability'] }),
    onMutate: () => setNotice(null),
  });

  if (isLoading || rewards.isPending || !active) return <Loading />;

  const balance = balanceOf(members.find((m) => m.id === active.id) ?? members[0]);
  const allowed = (rewards.data ?? []).filter((r) => audienceAllows(r.audience, active.role));
  const visible = filterItems(allowed, query, category);
  const lockById = new Map((availability.data ?? []).map((l) => [l.reward_id, l]));

  return (
    <View className="gap-3">
      {allowed.length > 0 ? (
        <SearchToggle
          query={query}
          onQuery={setQuery}
          category={category}
          onCategory={setCategory}
          categories={usedCategories(allowed, REWARD_CATEGORIES)}
          labelFor={(c) => t(`categories.reward.${c}`)}
        />
      ) : null}
      {notice ? (
        <Text className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success-ink">
          {notice}
        </Text>
      ) : null}
      <ErrorText message={request.isError ? getErrorMessage(request.error, t) : null} />
      {visible.length === 0 ? (
        <Text className="text-base text-ink-soft">{t('rewards.emptyMember')}</Text>
      ) : null}
      {groupByPeriod(visible).map((group, index) => (
        <Section
          key={group.period}
          id={`rewards:${group.period}`}
          title={t(`rewards.periods.${group.period}`)}
          hint={`${group.items.length}`}
          defaultOpen={index === 0}
          forceOpen={query !== '' || category !== null}
        >
          <View className="gap-2">
            {group.items.map((reward) => {
              const missing = missingPoints(reward.cost, balance);
              const lock = lockById.get(reward.id);
              const locked = !!lock?.reason;
              const expanded = openId === reward.id;
              return (
                <View key={reward.id} className="gap-2 rounded-2xl border border-line bg-card p-3">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={reward.name}
                    accessibilityState={{ expanded }}
                    onPress={() => setOpenId(expanded ? null : reward.id)}
                    className="min-h-11 flex-row items-center gap-3"
                  >
                    <Text className="w-8 text-center text-2xl">{reward.icon ?? '🎁'}</Text>
                    <Text className="flex-1 text-base text-ink">{reward.name}</Text>
                    <Text
                      className={`text-base font-semibold ${locked || missing > 0 ? 'text-ink-faint' : 'text-ink'}`}
                    >
                      {locked ? '🔒 ' : ''}
                      {t('rewards.costShort', { count: reward.cost })}
                    </Text>
                  </Pressable>
                  {expanded ? (
                    <View className="gap-2">
                      <Text className="text-sm text-ink-faint">
                        {t(`rewards.audiences.${reward.audience}`)}
                        {reward.is_shared ? ` · ${t('rewards.shared')}` : ''}
                      </Text>
                      {locked ? (
                        <Text className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn-ink">
                          🔒 {lockText(t, lock)}
                        </Text>
                      ) : null}
                      {missing > 0 ? (
                        <Text className="text-sm text-ink-faint">
                          {t('rewards.missing', { count: missing })}
                        </Text>
                      ) : null}
                      <Button
                        title={t('rewards.request')}
                        accessibilityLabel={t('rewards.requestFor', { name: reward.name })}
                        disabled={missing > 0 || locked}
                        loading={request.isPending && request.variables === reward.id}
                        onPress={() => request.mutate(reward.id)}
                      />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </Section>
      ))}
    </View>
  );
}
