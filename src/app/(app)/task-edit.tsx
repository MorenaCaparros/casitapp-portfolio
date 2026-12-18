import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { Button } from '@/components/Button';
import { TASK_CATEGORIES, type TaskCategory } from '@/features/categories/categories';
import { Choice } from '@/components/Choice';
import { ErrorText } from '@/components/ErrorText';
import { Loading } from '@/components/Loading';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { ToggleRow } from '@/components/ToggleRow';
import { useActiveMember } from '@/features/household/hooks';
import { canManage } from '@/features/household/profiles';
import { createTask, fetchTask, updateTask } from '@/features/tasks/api';
import {
  normalizeTaskInput,
  validateTask,
  type Task,
  type TaskEffort,
  type TaskKind,
  type TaskCadence,
} from '@/features/tasks/model';
import { getErrorMessage } from '@/lib/errors';

const EFFORTS: TaskEffort[] = ['low', 'medium', 'high', 'very_high'];
const KINDS: TaskKind[] = ['assigned', 'shared', 'free'];

export default function TaskEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { household, active, isChildMode, isLoading } = useActiveMember();
  const existing = useQuery({
    queryKey: ['task', id],
    queryFn: () => fetchTask(id as string),
    enabled: !!id,
  });

  if (isLoading || (id && existing.isPending)) return <Loading />;
  if (!active || isChildMode || !canManage(active)) return <Redirect href="/home" />;

  return (
    <TaskForm
      key={id ?? 'new'}
      id={id}
      task={existing.data ?? null}
      householdId={household?.id as string}
    />
  );
}

function TaskForm({
  id,
  task,
  householdId,
}: {
  id?: string;
  task: Task | null;
  householdId: string;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [name, setName] = useState(task?.name ?? '');
  const [icon, setIcon] = useState(task?.icon ?? '');
  const [category, setCategory] = useState<TaskCategory>(
    (task?.category as TaskCategory) ?? 'other',
  );
  const [effort, setEffort] = useState<TaskEffort>(task?.effort ?? 'medium');
  const [points, setPoints] = useState(String(task?.points_per_time ?? 5));
  const [kind, setKind] = useState<TaskKind>(task?.kind ?? 'assigned');
  const [quantity, setQuantity] = useState(String(task?.weekly_quantity ?? 1));
  const [maxPerWeek, setMaxPerWeek] = useState(
    task ? (task.max_per_week === null ? '' : String(task.max_per_week)) : '3',
  );
  const [priority, setPriority] = useState(task?.is_priority ?? false);
  const [rotation, setRotation] = useState(task?.rotation_enabled ?? true);
  const [cadence, setCadence] = useState<TaskCadence>((task?.cadence as TaskCadence) ?? 'weekly');
  const [optional, setOptional] = useState(task?.is_optional ?? false);
  const [isActive, setIsActive] = useState(task?.active ?? true);
  const [errors, setErrors] = useState<ReturnType<typeof validateTask>>({});

  const save = useMutation({
    mutationFn: () => {
      const input = normalizeTaskInput({
        name,
        icon,
        effort,
        points_per_time: Number(points),
        kind,
        weekly_quantity: Number(quantity),
        max_per_week: maxPerWeek.trim() === '' ? null : Number(maxPerWeek),
        is_priority: priority,
        rotation_enabled: rotation,
        active: isActive,
        category,
        cadence,
        is_optional: optional,
      });
      return id ? updateTask(id, input) : createTask(householdId, input);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['free-tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['task'] }),
      ]);
      router.back();
    },
  });

  function onSubmit() {
    const found = validateTask({ name, points, quantity, kind, maxPerWeek, cadence });
    setErrors(found);
    if (Object.keys(found).length === 0) save.mutate();
  }

  const numberError = (key: 'points' | 'quantity' | 'maxPerWeek') =>
    errors[key] === 'dailyMin'
      ? t('tasks.dailyMin')
      : errors[key]
        ? t('errors.invalidNumber')
        : undefined;

  return (
    <Screen>
      <TextField
        label={t('tasks.name')}
        value={name}
        onChangeText={setName}
        error={errors.name ? t('errors.required') : undefined}
        maxLength={80}
      />
      <TextField label={t('tasks.icon')} value={icon} onChangeText={setIcon} maxLength={8} />
      <Choice
        label={t('categories.label')}
        value={category}
        onChange={setCategory}
        options={TASK_CATEGORIES.map((c) => ({ value: c, label: t(`categories.task.${c}`) }))}
      />
      <Choice
        label={t('tasks.effort')}
        value={effort}
        onChange={setEffort}
        options={EFFORTS.map((value) => ({ value, label: t(`tasks.efforts.${value}`) }))}
      />
      <TextField
        label={t('tasks.points')}
        value={points}
        onChangeText={setPoints}
        keyboardType="number-pad"
        error={numberError('points')}
        hint={t('tasks.pointsHint')}
        maxLength={4}
      />
      <Choice
        label={t('tasks.kind')}
        value={kind}
        onChange={setKind}
        options={KINDS.map((value) => ({ value, label: t(`tasks.kinds.${value}`) }))}
      />
      {kind !== 'free' ? (
        <TextField
          label={t('tasks.quantity')}
          value={quantity}
          onChangeText={setQuantity}
          keyboardType="number-pad"
          error={numberError('quantity')}
          maxLength={3}
        />
      ) : (
        <TextField
          label={t('tasks.maxPerWeek')}
          value={maxPerWeek}
          onChangeText={setMaxPerWeek}
          keyboardType="number-pad"
          error={numberError('maxPerWeek')}
          hint={t('tasks.maxPerWeekHint')}
          maxLength={3}
        />
      )}
      {kind !== 'free' ? (
        <Choice
          label={t('tasks.cadence')}
          value={cadence}
          onChange={setCadence}
          options={[
            { value: 'weekly', label: t('tasks.cadences.weekly') },
            { value: 'daily', label: t('tasks.cadences.daily') },
          ]}
        />
      ) : null}
      {kind !== 'free' ? (
        <ToggleRow label={t('tasks.optional')} value={optional} onChange={setOptional} />
      ) : null}
      {kind !== 'free' && optional ? (
        <Text className="text-sm text-ink-faint">{t('tasks.optionalHint')}</Text>
      ) : null}
      {!optional || kind === 'free' ? (
        <ToggleRow label={t('tasks.priority')} value={priority} onChange={setPriority} />
      ) : null}
      {kind === 'assigned' ? (
        <ToggleRow label={t('tasks.rotation')} value={rotation} onChange={setRotation} />
      ) : null}
      <ToggleRow label={t('tasks.active')} value={isActive} onChange={setIsActive} />
      <Text className="text-sm text-ink-faint">{t('tasks.weekNote')}</Text>
      <ErrorText message={save.isError ? getErrorMessage(save.error, t) : null} />
      <Button title={t('tasks.save')} onPress={onSubmit} loading={save.isPending} />
    </Screen>
  );
}
