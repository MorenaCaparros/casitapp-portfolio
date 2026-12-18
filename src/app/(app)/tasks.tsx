import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { Button } from '@/components/Button';
import {
  TASK_CATEGORIES,
  filterItems,
  groupByCategory,
  usedCategories,
} from '@/features/categories/categories';
import { SearchToggle } from '@/features/categories/SearchToggle';
import { Section } from '@/components/Section';
import { SwipeToDelete } from '@/components/SwipeToDelete';
import { Loading } from '@/components/Loading';
import { Screen } from '@/components/Screen';
import { useActiveMember } from '@/features/household/hooks';
import { canManage } from '@/features/household/profiles';
import { LoadDefaultsButton } from '@/features/household/LoadDefaultsButton';
import { deleteTask, fetchTasks } from '@/features/tasks/api';
import { ErrorText } from '@/components/ErrorText';
import { getErrorMessage } from '@/lib/errors';

export default function Tasks() {
  const { t } = useTranslation();
  const router = useRouter();
  const { household, active, isChildMode, isLoading } = useActiveMember();
  const tasks = useQuery({
    queryKey: ['tasks', household?.id],
    queryFn: () => fetchTasks(household?.id as string),
    enabled: !!household?.id,
  });

  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => deleteTask(id),
    onSuccess: () =>
      Promise.all(
        ['tasks', 'free-tasks', 'task', 'assignments'].map((k) =>
          queryClient.invalidateQueries({ queryKey: [k] }),
        ),
      ),
  });

  if (isLoading || tasks.isPending) return <Loading />;
  if (!active || isChildMode || !canManage(active)) return <Redirect href="/home" />;

  return (
    <Screen>
      <Button title={t('tasks.add')} onPress={() => router.push('/task-edit')} />
      {tasks.data?.length === 0 ? (
        <>
          <Text className="text-base text-ink-soft">{t('tasks.empty')}</Text>
          {household ? <LoadDefaultsButton householdId={household.id} /> : null}
        </>
      ) : null}
      {(tasks.data?.length ?? 0) > 0 ? (
        <SearchToggle
          query={query}
          onQuery={setQuery}
          category={category}
          onCategory={setCategory}
          categories={usedCategories(tasks.data ?? [], TASK_CATEGORIES)}
          labelFor={(c) => t(`categories.task.${c}`)}
        />
      ) : null}
      <Text className="text-xs text-ink-faint">
        {t('tasks.swipeHint')} {t('tasks.weekNote')}
      </Text>
      <ErrorText message={remove.isError ? getErrorMessage(remove.error, t) : null} />
      {groupByCategory(
        filterItems(tasks.data ?? [], query, category),
        TASK_CATEGORIES,
        (i) => i.category,
      ).map((group, index) => (
        <Section
          key={group.category}
          id={`admin-tasks:${group.category}`}
          title={t(`categories.task.${group.category}`)}
          hint={`${group.items.length}`}
          defaultOpen={index === 0}
          forceOpen={query !== '' || category !== null}
        >
          <View className="gap-2">
            {group.items.map((task) => (
              <SwipeToDelete
                key={task.id}
                label={task.name}
                onDelete={() => remove.mutate(task.id)}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={task.name}
                  onPress={() => router.push({ pathname: '/task-edit', params: { id: task.id } })}
                  className={`min-h-14 flex-row items-center gap-3 rounded-2xl border border-line bg-card p-3 active:bg-muted ${task.active ? '' : 'opacity-50'}`}
                >
                  <Text className="w-8 text-center text-2xl">{task.icon ?? '•'}</Text>
                  <View className="flex-1">
                    <Text className="text-base font-medium text-ink">
                      {task.name}
                      {task.is_priority ? ` · ${t('week.priority')}` : ''}
                    </Text>
                    <Text className="text-sm text-ink-faint">
                      {t(`tasks.kinds.${task.kind}`).split(':')[0]}
                      {task.weekly_quantity
                        ? ` · ${t('tasks.perWeek', { count: task.weekly_quantity })}`
                        : ''}
                      {task.cadence === 'daily' ? ` · ${t('tasks.cadences.dailyShort')}` : ''}
                      {task.is_optional ? ` · ${t('tasks.optionalShort')}` : ''}
                      {task.active ? '' : ` · ${t('tasks.inactive')}`}
                    </Text>
                  </View>
                  <Text className="text-base font-semibold text-ink">
                    {t('tasks.pointsShort', { count: task.points_per_time })}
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
