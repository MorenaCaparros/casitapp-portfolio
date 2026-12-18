import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { Section } from '@/components/Section';
import { Segmented } from '@/components/Segmented';
import { fetchModes, setAvailability, type AvailabilityMode } from '@/features/availability/api';
import { getErrorMessage } from '@/lib/errors';

type Props = { weekId: string; memberId: string; memberName: string; isSelf: boolean };
type Value = 'normal' | AvailabilityMode;

/** Modo de la semana: normal, ocupado o ausente. Solo con la semana abierta. */
export function AvailabilityPicker({ weekId, memberId, memberName, isSelf }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const modes = useQuery({ queryKey: ['modes', weekId], queryFn: () => fetchModes(weekId) });
  const current: Value = modes.data?.find((m) => m.member_id === memberId)?.mode ?? 'normal';

  const change = useMutation({
    mutationFn: (value: Value) =>
      setAvailability(memberId, weekId, value === 'normal' ? null : value),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['modes'] }),
        queryClient.invalidateQueries({ queryKey: ['assignments'] }),
      ]),
  });

  const title = isSelf ? t('availability.title') : t('availability.titleFor', { name: memberName });

  return (
    <Section id="mine:availability" title={title} hint={t(`availability.${current}`)}>
      <View className="gap-2">
        <Segmented
          value={current}
          onChange={(value) => change.mutate(value)}
          options={[
            { value: 'normal', label: t('availability.normal') },
            { value: 'busy', label: t('availability.busy') },
            { value: 'away', label: t('availability.away') },
          ]}
        />
        {current === 'busy' ? (
          <Text className="text-sm text-ink-soft">{t('availability.busyHint')}</Text>
        ) : null}
        {current === 'away' ? (
          <Text className="text-sm text-ink-soft">
            {t('availability.awayHint')} {t('availability.awayLocked')}
          </Text>
        ) : null}
        <ErrorText message={change.isError ? getErrorMessage(change.error, t) : null} />
      </View>
    </Section>
  );
}
