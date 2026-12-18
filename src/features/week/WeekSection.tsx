import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { Section } from '@/components/Section';
import { RoundButton } from '@/components/Stepper';
import { AvailabilityPicker } from '@/features/availability/AvailabilityPicker';
import { filterItems, TASK_CATEGORIES, usedCategories } from '@/features/categories/categories';
import { SearchToggle } from '@/features/categories/SearchToggle';
import { SwapsSection } from '@/features/swaps/SwapsSection';
import type { Household } from '@/features/household/api';
import { applySelfDone } from '@/features/offline/optimistic';
import { generateWeek, type AssignmentWithTask } from '@/features/week/api';
import { currentWeekStart, parseDateString, toDateString } from '@/features/week/dates';
import { useCurrentWeek, useFreeTasks, useWeekAssignments } from '@/features/week/hooks';
import { dailyTarget, weekDayNumber } from '@/features/week/progress';
import { sortLines } from '@/features/week/review';
import { TaskGroups } from '@/features/week/TaskGroups';
import { submitAction } from '@/lib/actions';
import { getErrorMessage } from '@/lib/errors';

type Props = {
  household: Household;
  /** Perfil que está usando el celular. */
  memberId: string;
  memberName: string;
  /** Solo el administrador (y fuera del modo niño) arma la semana. */
  canGenerate: boolean;
  /** ¿Es mi propio perfil (y no el de un niño que usa mi celular)? */
  isSelf?: boolean;
  /** Los perfiles sin cuenta (adolescentes) no cambian modo ni proponen intercambios desde acá. */
  canAct?: boolean;
  onSwap?: (assignmentId: string) => void;
  /** Mi perfil (la cuenta), aunque el celular lo esté usando un niño. */
  accountMemberId?: string;
};

function dayLabel(value: string, language: string) {
  return parseDateString(value).toLocaleDateString(language, { day: 'numeric', month: 'short' });
}

export function WeekSection({
  household,
  memberId,
  memberName,
  canGenerate,
  isSelf = true,
  canAct = true,
  onSwap,
  accountMemberId,
}: Props) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const week = useCurrentWeek(household.id);
  const assignments = useWeekAssignments(week.data?.id);
  const freeTasks = useFreeTasks(household.id);

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['week'] }),
      queryClient.invalidateQueries({ queryKey: ['assignments'] }),
    ]);

  const create = useMutation({
    mutationFn: () =>
      generateWeek(household.id, currentWeekStart(new Date(), household.week_start_dow)),
    onSuccess: refresh,
  });
  const [queuedNotice, setQueuedNotice] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const mark = useMutation({
    // Una marca nueva de la misma tarea reemplaza a la anterior si todavía no se mandó.
    mutationFn: (input: { id: string; value: number }) =>
      submitAction(
        'mark_done',
        { assignmentId: input.id, value: input.value },
        { key: `mark:${input.id}` },
      ),
    onMutate: (input) => applySelfDone(queryClient, input.id, input.value),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['reward-availability'] });
      if (result === 'done') return queryClient.invalidateQueries({ queryKey: ['assignments'] });
    },
    // Si el servidor no la acepta, se vuelve a cargar y el contador vuelve a su valor real.
    onError: () => queryClient.invalidateQueries({ queryKey: ['assignments'] }),
  });
  const take = useMutation({
    mutationFn: (taskId: string) => submitAction('take_free', { taskId, memberId }),
    onMutate: () => setQueuedNotice(false),
    onSuccess: (result) => {
      if (result === 'queued') setQueuedNotice(true);
      return refresh();
    },
  });

  if (week.isPending) return null;

  if (!week.data) {
    return (
      <View className="gap-3 rounded-2xl border border-line p-4">
        <Text className="text-lg font-semibold text-ink">{t('week.title')}</Text>
        <Text className="text-base text-ink-soft">
          {canGenerate ? t('week.noWeek') : t('week.noWeekMember')}
        </Text>
        <ErrorText message={create.isError ? getErrorMessage(create.error, t) : null} />
        {canGenerate ? (
          <Button
            title={t('week.createWeek')}
            onPress={() => create.mutate()}
            loading={create.isPending}
          />
        ) : null}
      </View>
    );
  }

  const open = week.data.status === 'open';
  const dayNumber = weekDayNumber(week.data.start_date, toDateString(new Date()));
  const mine = sortLines(
    (assignments.data ?? [])
      .filter((a) => a.member_id === memberId && a.quota > 0)
      .map((a) => ({ ...a, name: a.tasks?.name ?? '', priority: a.priority_snapshot })),
  );
  const takenFree = new Set(mine.filter((a) => a.source === 'free_taken').map((a) => a.task_id));
  const searchable = [
    ...mine.map((a) => ({ name: a.name, category: a.tasks?.category ?? null })),
    ...(freeTasks.data ?? []),
  ];
  const filtering = query !== '' || category !== null;
  const shown = filterItems(
    mine.map((a) => ({ ...a, category: a.tasks?.category ?? null })),
    query,
    category,
  );
  const free = filterItems(freeTasks.data ?? [], query, category);

  return (
    <View className="gap-3">
      <View className="flex-row items-baseline justify-between">
        <Text className="text-lg font-semibold text-ink">{t('week.title')}</Text>
        <Text className="text-sm text-ink-faint">
          {t('week.range', {
            start: dayLabel(week.data.start_date, i18n.language),
            end: dayLabel(week.data.end_date, i18n.language),
          })}
          {' · '}
          {t(`week.status.${week.data.status}`)}
        </Text>
      </View>

      {week.data.status === 'in_review' ? (
        <Text className="rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn-ink">
          {t('week.reviewHint')}
        </Text>
      ) : null}
      {week.data.status === 'closed' ? (
        <Text className="text-sm text-ink-faint">{t('week.closedHint')}</Text>
      ) : null}

      {canAct ? (
        <SwapsSection weekId={week.data.id} memberId={memberId} accountMemberId={accountMemberId} />
      ) : null}

      {searchable.length > 0 ? (
        <SearchToggle
          query={query}
          onQuery={setQuery}
          category={category}
          onCategory={setCategory}
          categories={usedCategories(searchable, TASK_CATEGORIES)}
          labelFor={(c) => t(`categories.task.${c}`)}
        />
      ) : null}

      <ErrorText message={mark.isError ? getErrorMessage(mark.error, t) : null} />

      {mine.length === 0 ? (
        <Text className="text-base text-ink-soft">
          {t('week.noTasksFor', { name: memberName })}
        </Text>
      ) : (
        <TaskGroups
          scope="mine"
          lines={shown}
          dayNumber={dayNumber}
          forceOpen={filtering}
          renderLine={(a) => (
            <TaskRow
              assignment={a}
              editable={open}
              expectedToday={
                a.cadence_snapshot === 'daily' && a.source !== 'free_taken'
                  ? dailyTarget(a.quota, dayNumber)
                  : undefined
              }
              onChange={(value) => mark.mutate({ id: a.id, value })}
              onSwap={
                canAct && onSwap && a.source !== 'free_taken' ? () => onSwap(a.id) : undefined
              }
            />
          )}
        />
      )}

      {queuedNotice ? (
        <Text className="text-sm text-brand-ink">{t('offline.queuedNotice')}</Text>
      ) : null}
      <ErrorText message={take.isError ? getErrorMessage(take.error, t) : null} />
      {open && free.length > 0 ? (
        <Section
          id="mine:free"
          title={t('week.free')}
          hint={`${free.length}`}
          forceOpen={filtering}
        >
          <Text className="text-sm text-ink-faint">{t('week.freeHint')}</Text>
          {free.map((task) => (
            <View key={task.id} className="flex-row items-center gap-3">
              <Text className="flex-1 text-base text-ink">
                {task.icon ? `${task.icon} ` : ''}
                {task.name}
                <Text className="text-sm text-ink-faint">
                  {'  '}
                  {t('tasks.pointsShort', { count: task.points_per_time })}
                </Text>
              </Text>
              <View className="w-28">
                <Button
                  title={takenFree.has(task.id) ? `${t('week.take')} +1` : t('week.take')}
                  variant="secondary"
                  accessibilityLabel={`${t('week.take')}: ${task.name}`}
                  onPress={() => take.mutate(task.id)}
                  loading={take.isPending && take.variables === task.id}
                />
              </View>
            </View>
          ))}
        </Section>
      ) : null}

      {open && canAct ? (
        <AvailabilityPicker
          weekId={week.data.id}
          memberId={memberId}
          memberName={memberName}
          isSelf={isSelf}
        />
      ) : null}
    </View>
  );
}

/** Una fila por tarea: nombre, contador y +/−. "Intercambiar" aparece al tocar el nombre. */
function TaskRow({
  assignment,
  editable,
  onChange,
  onSwap,
  expectedToday,
}: {
  assignment: AssignmentWithTask & { priority: boolean };
  editable: boolean;
  onChange: (value: number) => void;
  onSwap?: () => void;
  /** Para las diarias: cuántas deberías llevar a hoy. */
  expectedToday?: number;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const taskName = assignment.tasks?.name ?? '';
  const done = Math.min(assignment.self_done_count, assignment.quota);
  const canSwap = editable && !!onSwap;
  // Solo lo que cambia qué hay que hacer; lo normal no lleva etiqueta.
  const notes = [
    assignment.priority ? t('week.priority') : null,
    assignment.optional_snapshot ? t('week.optional') : null,
    assignment.source === 'free_taken' ? t('week.source.free_taken') : null,
  ].filter(Boolean);
  const behind =
    editable && expectedToday !== undefined && done < expectedToday && expectedToday > 0;

  return (
    <View className="gap-2 rounded-2xl border border-line bg-card px-3 py-2">
      <View className="flex-row items-center gap-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={taskName}
          accessibilityState={{ expanded, disabled: !canSwap }}
          disabled={!canSwap}
          onPress={() => setExpanded(!expanded)}
          className="min-h-11 flex-1 justify-center"
        >
          <Text className="text-base text-ink">
            {assignment.tasks?.icon ? `${assignment.tasks.icon} ` : ''}
            {taskName}
          </Text>
          {notes.length > 0 ? (
            <Text className="text-xs text-ink-faint">{notes.join(' · ')}</Text>
          ) : null}
          {behind ? (
            <Text className="text-xs text-warn-ink">
              {t('week.dailyTarget', { count: expectedToday })}
            </Text>
          ) : null}
        </Pressable>
        {editable ? (
          <RoundButton
            symbol="−"
            label={`${t('week.unmarkOne')}: ${taskName}`}
            disabled={done <= 0}
            onPress={() => onChange(done - 1)}
          />
        ) : null}
        <Text
          accessibilityLabel={`${taskName}: ${t('week.doneOf', { done, total: assignment.quota })}`}
          className={`min-w-10 text-center text-base font-semibold ${done >= assignment.quota ? 'text-success-ink' : 'text-ink'}`}
        >
          {done}/{assignment.quota}
        </Text>
        {editable ? (
          <RoundButton
            symbol="+"
            label={`${t('week.markOne')}: ${taskName}`}
            disabled={done >= assignment.quota}
            onPress={() => onChange(done + 1)}
          />
        ) : null}
      </View>
      {expanded && canSwap ? (
        <Button
          title={t('swaps.swap')}
          variant="secondary"
          accessibilityLabel={t('swaps.swapTask', { name: taskName })}
          onPress={onSwap}
        />
      ) : null}
    </View>
  );
}
