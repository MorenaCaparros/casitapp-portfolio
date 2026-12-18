import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { useCurrentWeek, useWeekAssignments } from '@/features/week/hooks';
import { weekProgress } from '@/features/week/progress';

/** Resumen de la semana para el Inicio: cuánto marcó la persona. El detalle está en la pestaña Tareas. */
export function WeekSummary({ householdId, memberId }: { householdId: string; memberId: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const week = useCurrentWeek(householdId);
  const assignments = useWeekAssignments(week.data?.id);

  if (week.isPending) return null;
  const { total, done, ratio } = weekProgress(assignments.data ?? [], memberId);

  return (
    <Card>
      <Text className="text-lg font-semibold text-ink">{t('week.title')}</Text>
      {!week.data ? (
        <Text className="text-base text-ink-soft">{t('week.noWeekMember')}</Text>
      ) : total === 0 ? (
        <Text className="text-base text-ink-soft">{t('week.noTasks')}</Text>
      ) : (
        <View className="gap-2">
          <Text className="text-base text-ink">{t('week.summary', { done, total })}</Text>
          <View
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: total, now: done }}
            className="h-3 overflow-hidden rounded-full bg-muted"
          >
            <View
              className="h-3 rounded-full bg-brand"
              style={{ width: `${Math.round(ratio * 100)}%` }}
            />
          </View>
        </View>
      )}
      <Button
        title={t('week.seeTasks')}
        variant="secondary"
        onPress={() => router.push('/semana')}
      />
    </Card>
  );
}
