import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/Button';
import { REWARD_CATEGORIES, type RewardCategory } from '@/features/categories/categories';
import { Choice } from '@/components/Choice';
import { ErrorText } from '@/components/ErrorText';
import { Loading } from '@/components/Loading';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { ToggleRow } from '@/components/ToggleRow';
import { useActiveMember } from '@/features/household/hooks';
import { canManage } from '@/features/household/profiles';
import { createReward, fetchReward, updateReward, type Reward } from '@/features/rewards/api';
import type {
  LimitPeriod,
  RewardAudience,
  UnlockRequires,
  UnlockScope,
} from '@/features/rewards/model';
import { getErrorMessage } from '@/lib/errors';

const AUDIENCES: RewardAudience[] = ['all', 'adults', 'minors'];

export default function RewardEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { household, active, isChildMode, isLoading } = useActiveMember();
  const existing = useQuery({
    queryKey: ['reward', id],
    queryFn: () => fetchReward(id as string),
    enabled: !!id,
  });

  if (isLoading || (id && existing.isPending)) return <Loading />;
  if (!active || isChildMode || !canManage(active)) return <Redirect href="/home" />;

  return (
    <RewardForm
      key={id ?? 'new'}
      id={id}
      reward={existing.data ?? null}
      householdId={household?.id as string}
    />
  );
}

function RewardForm({
  id,
  reward,
  householdId,
}: {
  id?: string;
  reward: Reward | null;
  householdId: string;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [name, setName] = useState(reward?.name ?? '');
  const [icon, setIcon] = useState(reward?.icon ?? '');
  const [category, setCategory] = useState<RewardCategory>(
    (reward?.category as RewardCategory) ?? 'other',
  );
  const [cost, setCost] = useState(String(reward?.cost ?? 50));
  const [audience, setAudience] = useState<RewardAudience>(reward?.audience ?? 'all');
  const [shared, setShared] = useState(reward?.is_shared ?? false);
  const [requires, setRequires] = useState<UnlockRequires>(
    (reward?.unlock_requires as UnlockRequires) ?? 'none',
  );
  const [scope, setScope] = useState<UnlockScope>((reward?.unlock_scope as UnlockScope) ?? 'me');
  const [period, setPeriod] = useState<LimitPeriod | 'none'>(
    (reward?.limit_period as LimitPeriod | null) ?? 'none',
  );
  const [isActive, setIsActive] = useState(reward?.active ?? true);
  const [errors, setErrors] = useState<{ name?: boolean; cost?: boolean }>({});

  const save = useMutation({
    mutationFn: () => {
      const input = {
        name: name.trim(),
        icon: icon.trim() || null,
        cost: Number(cost),
        audience,
        is_shared: shared,
        active: isActive,
        category,
        unlock_requires: requires,
        unlock_scope: requires === 'none' ? 'me' : scope,
        limit_period: period === 'none' ? null : period,
      };
      return id ? updateReward(id, input) : createReward(householdId, input);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['rewards'] });
      await queryClient.invalidateQueries({ queryKey: ['reward'] });
      router.back();
    },
  });

  function onSubmit() {
    const found = {
      name: !name.trim() || undefined,
      cost: !/^\d+$/.test(cost.trim()) || Number(cost) < 1 || undefined,
    };
    setErrors(found);
    if (!found.name && !found.cost) save.mutate();
  }

  return (
    <Screen>
      <TextField
        label={t('rewards.name')}
        value={name}
        onChangeText={setName}
        error={errors.name ? t('errors.required') : undefined}
        maxLength={80}
      />
      <TextField label={t('rewards.icon')} value={icon} onChangeText={setIcon} maxLength={8} />
      <Choice
        label={t('categories.label')}
        value={category}
        onChange={setCategory}
        options={REWARD_CATEGORIES.map((c) => ({ value: c, label: t(`categories.reward.${c}`) }))}
      />
      <TextField
        label={t('rewards.cost')}
        value={cost}
        onChangeText={setCost}
        keyboardType="number-pad"
        error={errors.cost ? t('errors.invalidNumber') : undefined}
        maxLength={5}
      />
      <Choice
        label={t('rewards.audience')}
        value={audience}
        onChange={setAudience}
        options={AUDIENCES.map((value) => ({ value, label: t(`rewards.audiences.${value}`) }))}
      />
      <Choice
        label={t('rewards.requires')}
        value={requires}
        onChange={setRequires}
        options={(['none', 'daily', 'weekly'] as const).map((value) => ({
          value,
          label: t(`rewards.requiresOptions.${value}`),
        }))}
      />
      {requires !== 'none' ? (
        <Choice
          label={t('rewards.scope')}
          value={scope}
          onChange={setScope}
          options={(['me', 'all'] as const).map((value) => ({
            value,
            label: t(`rewards.scopeOptions.${value}`),
          }))}
        />
      ) : null}
      <Choice
        label={t('rewards.limit')}
        value={period}
        onChange={setPeriod}
        options={(['none', 'day', 'week', 'month'] as const).map((value) => ({
          value,
          label: t(`rewards.limitOptions.${value}`),
        }))}
      />
      <ToggleRow label={t('rewards.sharedToggle')} value={shared} onChange={setShared} />
      <ToggleRow label={t('rewards.active')} value={isActive} onChange={setIsActive} />
      <ErrorText message={save.isError ? getErrorMessage(save.error, t) : null} />
      <Button title={t('rewards.save')} onPress={onSubmit} loading={save.isPending} />
    </Screen>
  );
}
