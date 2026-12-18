import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import {
  REWARD_CATEGORIES,
  filterItems,
  groupByCategory,
  usedCategories,
} from '@/features/categories/categories';
import { SearchToggle } from '@/features/categories/SearchToggle';
import { Section } from '@/components/Section';
import { ErrorText } from '@/components/ErrorText';
import { SwipeToDelete } from '@/components/SwipeToDelete';
import { Loading } from '@/components/Loading';
import { Screen } from '@/components/Screen';
import { LoadDefaultsButton } from '@/features/household/LoadDefaultsButton';
import { useActiveMember } from '@/features/household/hooks';
import { canManage } from '@/features/household/profiles';
import { deleteReward } from '@/features/rewards/api';
import { useRewards } from '@/features/rewards/hooks';
import { getErrorMessage } from '@/lib/errors';

/** Crear y editar las recompensas del hogar (solo el administrador). */
export default function RewardsAdmin() {
  const { t } = useTranslation();
  const router = useRouter();
  const { household, active, isChildMode, isLoading } = useActiveMember();
  const rewards = useRewards(household?.id, true);

  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => deleteReward(id),
    onSuccess: () =>
      Promise.all(
        ['rewards', 'reward', 'vouchers'].map((k) =>
          queryClient.invalidateQueries({ queryKey: [k] }),
        ),
      ),
  });

  if (isLoading || rewards.isPending) return <Loading />;
  if (!active || isChildMode || !canManage(active)) return <Redirect href="/home" />;

  return (
    <Screen>
      <Button title={t('rewards.add')} onPress={() => router.push('/reward-edit')} />
      {rewards.data?.length === 0 ? (
        <>
          <Text className="text-base text-ink-soft">{t('rewards.empty')}</Text>
          {household ? <LoadDefaultsButton householdId={household.id} /> : null}
        </>
      ) : null}
      {(rewards.data?.length ?? 0) > 0 ? (
        <SearchToggle
          query={query}
          onQuery={setQuery}
          category={category}
          onCategory={setCategory}
          categories={usedCategories(rewards.data ?? [], REWARD_CATEGORIES)}
          labelFor={(c) => t(`categories.reward.${c}`)}
        />
      ) : null}
      <Text className="text-sm text-ink-faint">{t('rewards.swipeHint')}</Text>
      <ErrorText message={remove.isError ? getErrorMessage(remove.error, t) : null} />
      {groupByCategory(
        filterItems(rewards.data ?? [], query, category),
        REWARD_CATEGORIES,
        (i) => i.category,
      ).map((group, index) => (
        <Section
          key={group.category}
          id={`admin-rewards:${group.category}`}
          title={t(`categories.reward.${group.category}`)}
          hint={`${group.items.length}`}
          defaultOpen={index === 0}
          forceOpen={query !== '' || category !== null}
        >
          <View className="gap-2">
            {group.items.map((reward) => (
              <SwipeToDelete
                key={reward.id}
                label={reward.name}
                onDelete={() => remove.mutate(reward.id)}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={reward.name}
                  onPress={() =>
                    router.push({ pathname: '/reward-edit', params: { id: reward.id } })
                  }
                  className={`min-h-14 flex-row items-center gap-3 rounded-2xl border border-line bg-card p-3 active:bg-muted ${reward.active ? '' : 'opacity-50'}`}
                >
                  <Text className="w-8 text-center text-2xl">{reward.icon ?? '🎁'}</Text>
                  <View className="flex-1">
                    <Text className="text-base font-medium text-ink">{reward.name}</Text>
                    <Text className="text-sm text-ink-faint">
                      {t(`rewards.audiences.${reward.audience}`)}
                      {reward.is_shared ? ` · ${t('rewards.shared')}` : ''}
                      {reward.limit_period
                        ? ` · ${t(`rewards.periods.${reward.limit_period}`)}`
                        : ''}
                      {reward.unlock_requires !== 'none' ? ' · 🔒' : ''}
                      {reward.active ? '' : ` · ${t('rewards.inactive')}`}
                    </Text>
                  </View>
                  <Text className="text-base font-semibold text-ink-soft">
                    {t('rewards.costShort', { count: reward.cost })}
                  </Text>
                </Pressable>
              </SwipeToDelete>
            ))}
          </View>
        </Section>
      ))}
    </Screen>
  );
}
