import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { useBonusTiers, useStreak } from '@/features/rewards/hooks';
import { nextBonus } from '@/features/rewards/model';

/** Racha en una línea: "Todavía sin racha" al principio y, cuando hay, cuántas semanas lleva. */
export function StreakCard({ memberId, householdId }: { memberId: string; householdId: string }) {
  const { t } = useTranslation();
  const streak = useStreak(memberId);
  const tiers = useBonusTiers(householdId);

  if (!streak.data) return null;
  const current = streak.data.current_weeks;
  const pct = nextBonus(current, tiers.data ?? []);

  return (
    <View className="flex-row items-center gap-3 rounded-2xl bg-flame-soft px-4 py-3">
      <Text className="text-2xl">{current > 0 ? '🔥' : '🌱'}</Text>
      <View className="flex-1">
        <Text className="text-base font-semibold text-flame-ink">
          {current > 0 ? t('streak.weeks', { count: current }) : t('streak.none')}
        </Text>
        <Text className="text-sm text-flame-ink">
          {pct > 0 ? t('streak.nextShort', { pct }) : t('streak.nextNone')}
        </Text>
      </View>
    </View>
  );
}
