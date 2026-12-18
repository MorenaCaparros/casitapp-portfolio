import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { Loading } from '@/components/Loading';
import { Screen } from '@/components/Screen';
import { Stepper } from '@/components/Stepper';
import { TextField } from '@/components/TextField';
import { useActiveMember } from '@/features/household/hooks';
import { hidePendingReview } from '@/features/offline/optimistic';
import { useMemberAssignments, useReview } from '@/features/week/hooks';
import {
  buildExceptions,
  changeCompleted,
  changeHalf,
  incompleteOf,
  sortLines,
  type LineEdit,
  type ReviewLine,
} from '@/features/week/review';
import { submitAction } from '@/lib/actions';
import { getErrorMessage } from '@/lib/errors';

export default function Review() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  // Dos entradas: una revisión pendiente (`id`) o "Revisar ahora" a una persona en la semana abierta (`weekId` + `memberId`).
  const params = useLocalSearchParams<{ id?: string; weekId?: string; memberId?: string }>();
  const id = params.id;
  const { me, members, isChildMode, isLoading } = useActiveMember();
  const review = useReview(id);
  const weekId = id ? review.data?.week_id : params.weekId;
  const targetId = id ? review.data?.member_id : params.memberId;
  const assignments = useMemberAssignments(weekId, targetId);
  const [edits, setEdits] = useState<Record<string, LineEdit>>({});
  const [open, setOpen] = useState<string | null>(null);

  const lines: ReviewLine[] = useMemo(
    () =>
      sortLines(
        (assignments.data ?? [])
          .filter((a) => a.quota > 0)
          .map((a) => ({
            id: a.id,
            name: a.tasks?.name ?? '',
            icon: a.tasks?.icon ?? null,
            quota: a.quota,
            // Una opcional parte de lo que la persona marcó (igual que en el servidor): "Todo OK" no paga lo que nadie hizo.
            completed: a.optional_snapshot
              ? Math.min(a.self_done_count, a.quota)
              : a.completed_times,
            half: a.optional_snapshot ? 0 : a.half_done_times,
            optional: a.optional_snapshot,
            priority: a.priority_snapshot,
            comment: a.review_comment,
          })),
      ),
    [assignments.data],
  );
  const exceptions = buildExceptions(lines, edits);

  const confirm = useMutation({
    mutationFn: (list: typeof exceptions) =>
      id
        ? submitAction('confirm_review', {
            reviewId: id,
            exceptions: list,
            reviewerId: me?.id as string,
          })
        : submitAction(
            'review_member',
            {
              weekId: weekId as string,
              memberId: targetId as string,
              exceptions: list,
              reviewerId: me?.id as string,
            },
            { key: `review:${weekId}:${targetId}` },
          ),
    onSuccess: async (result) => {
      // Sin conexión queda guardada: se saca de la lista ya y se manda cuando vuelva internet.
      if (result === 'queued' && id) hidePendingReview(queryClient, id);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['reviews'] }),
        queryClient.invalidateQueries({ queryKey: ['review-lines'] }),
        queryClient.invalidateQueries({ queryKey: ['review'] }),
        queryClient.invalidateQueries({ queryKey: ['week'] }),
        queryClient.invalidateQueries({ queryKey: ['assignments'] }),
        queryClient.invalidateQueries({ queryKey: ['household-members'] }),
      ]);
      router.replace('/home');
    },
  });

  if (isLoading || (id && review.isPending)) return <Loading />;
  if (!me || isChildMode) return <Redirect href="/home" />;
  const member = id ? review.data?.member : members.find((m) => m.id === targetId);
  if (!member || (id && (!review.data || review.data.status !== 'pending'))) {
    return (
      <Screen>
        <Text className="text-base text-ink">
          {id && review.data && review.data.status !== 'pending'
            ? t('reviews.alreadyDone')
            : t('reviews.notFound')}
        </Text>
        <Button
          title={t('common.back')}
          variant="secondary"
          onPress={() => router.replace('/home')}
        />
      </Screen>
    );
  }

  function editOf(line: ReviewLine): LineEdit {
    return edits[line.id] ?? { completed: line.completed, half: line.half };
  }

  return (
    <Screen>
      <View className="flex-row items-center gap-3">
        <Avatar member={member} size={48} />
        <Text className="flex-1 text-xl font-bold text-ink">
          {t('reviews.title', { name: member.display_name })}
        </Text>
      </View>
      <Text className="text-base text-ink-soft">{t('reviews.intro')}</Text>
      {!id ? <Text className="text-sm text-ink-faint">{t('reviews.nowHint')}</Text> : null}

      {assignments.isPending ? <Loading /> : null}
      {assignments.isSuccess && lines.length === 0 ? (
        <Text className="text-base text-ink-soft">{t('reviews.nothing')}</Text>
      ) : null}

      <View className="gap-3">
        {lines.map((line) => {
          const edit = editOf(line);
          const changed = buildExceptions([line], { [line.id]: edit }).length > 0;
          const incomplete = incompleteOf(line.quota, edit.completed, edit.half);
          const expanded = open === line.id;
          return (
            <View
              key={line.id}
              className={`gap-2 rounded-2xl border p-3 ${changed ? 'border-warn bg-warn-soft' : 'border-line'}`}
            >
              <View className="flex-row items-center gap-2">
                <Text className="flex-1 text-base font-medium text-ink">
                  {line.icon ? `${line.icon} ` : ''}
                  {line.name}
                  {line.priority ? ` · ${t('week.priority')}` : ''}
                  {line.optional ? ` · ${t('week.optional')}` : ''}
                </Text>
                <Text className="text-base font-semibold text-ink">
                  {edit.completed}/{line.quota}
                </Text>
              </View>
              {incomplete > 0 || edit.half > 0 ? (
                <Text className="text-sm text-warn-ink">
                  {t('reviews.half')}: {edit.half} ·{' '}
                  {t('reviews.incomplete', { count: incomplete })}
                </Text>
              ) : null}

              {expanded ? (
                <View className="gap-3">
                  <Stepper
                    label={t('reviews.completed')}
                    value={edit.completed}
                    min={0}
                    max={line.quota}
                    onChange={(v) =>
                      setEdits({
                        ...edits,
                        [line.id]: changeCompleted(line, edit, v - edit.completed),
                      })
                    }
                  />
                  <Stepper
                    label={t('reviews.half')}
                    value={edit.half}
                    min={0}
                    max={line.quota}
                    onChange={(v) =>
                      setEdits({ ...edits, [line.id]: changeHalf(line, edit, v - edit.half) })
                    }
                  />
                  <TextField
                    label={t('reviews.comment')}
                    value={edit.comment ?? ''}
                    onChangeText={(text) =>
                      setEdits({ ...edits, [line.id]: { ...edit, comment: text } })
                    }
                    maxLength={500}
                  />
                  <Button
                    title={t('reviews.undo')}
                    variant="secondary"
                    onPress={() => {
                      const { [line.id]: _removed, ...rest } = edits;
                      setEdits(rest);
                      setOpen(null);
                    }}
                  />
                </View>
              ) : (
                <Button
                  title={t('reviews.change')}
                  variant="secondary"
                  accessibilityLabel={`${t('reviews.change')}: ${line.name}`}
                  onPress={() => setOpen(line.id)}
                />
              )}
            </View>
          );
        })}
      </View>

      <ErrorText message={confirm.isError ? getErrorMessage(confirm.error, t) : null} />
      {exceptions.length === 0 ? (
        <Button
          title={t('reviews.allOk')}
          onPress={() => confirm.mutate([])}
          loading={confirm.isPending}
        />
      ) : (
        <Button
          title={t('reviews.confirmChanges')}
          onPress={() => confirm.mutate(exceptions)}
          loading={confirm.isPending}
        />
      )}
    </Screen>
  );
}
