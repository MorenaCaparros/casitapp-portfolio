import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { useCurrentWeek, useValidatedIds, useWeekAssignments } from '@/features/week/hooks';
import { weekDayNumber, weekProgress } from '@/features/week/progress';
import { sortLines } from '@/features/week/review';
import { toDateString } from '@/features/week/dates';
import { TaskGroups } from '@/features/week/TaskGroups';

/** Las tareas de otra persona del hogar, en solo lectura. Si soy su validador, puedo revisarla ahora. */
export function OtherTasks({
  householdId,
  myMemberId,
  member,
}: {
  householdId: string;
  myMemberId: string;
  member: { id: string; display_name: string };
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const week = useCurrentWeek(householdId);
  const assignments = useWeekAssignments(week.data?.id);
  const validated = useValidatedIds(myMemberId);

  if (week.isPending) return null;
  if (!week.data) return <Text className="text-base text-ink-soft">{t('week.noWeekMember')}</Text>;

  const all = assignments.data ?? [];
  const lines = sortLines(
    all
      .filter((a) => a.member_id === member.id && a.quota > 0)
      .map((a) => ({ ...a, name: a.tasks?.name ?? '', priority: a.priority_snapshot })),
  );
  const { done, total } = weekProgress(all, member.id);
  const canReviewNow =
    week.data.status === 'open' && total > 0 && (validated.data ?? []).includes(member.id);

  return (
    <View className="gap-3">
      <Text className="text-sm text-ink-faint">
        {t('tasksTab.readOnly', { name: member.display_name })}
      </Text>
      {total > 0 ? (
        <Text className="text-base font-semibold text-ink">
          {t('reviews.saidDone', { done, total })}
        </Text>
      ) : (
        <Text className="text-base text-ink-soft">
          {t('week.noTasksFor', { name: member.display_name })}
        </Text>
      )}
      <TaskGroups
        scope="other"
        lines={lines}
        dayNumber={weekDayNumber(week.data.start_date, toDateString(new Date()))}
        renderLine={(a) => (
          <View className="flex-row items-center gap-2 rounded-2xl border border-line bg-card p-3">
            <Text className="flex-1 text-base text-ink">
              {a.tasks?.icon ? `${a.tasks.icon} ` : ''}
              {a.name}
              {a.priority ? ` · ${t('week.priority')}` : ''}
              {a.optional_snapshot ? ` · ${t('week.optional')}` : ''}
            </Text>
            <Text className="text-base font-semibold text-ink">
              {Math.min(a.self_done_count, a.quota)}/{a.quota}
            </Text>
          </View>
        )}
      />
      {canReviewNow ? (
        <Button
          title={t('reviews.now')}
          accessibilityLabel={`${t('reviews.now')}: ${member.display_name}`}
          onPress={() =>
            router.push({
              pathname: '/review',
              params: { weekId: week.data!.id, memberId: member.id },
            })
          }
        />
      ) : null}
    </View>
  );
}
