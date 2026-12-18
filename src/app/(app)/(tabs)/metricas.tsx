import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Card } from '@/components/Card';

import { Loading } from '@/components/Loading';
import { Screen } from '@/components/Screen';
import { Section } from '@/components/Section';
import { Segmented } from '@/components/Segmented';
import { useActiveMember } from '@/features/household/hooks';
import { fetchMetrics } from '@/features/metrics/api';
import {
  compare,
  completionRate,
  pointsByWeek,
  topTasks,
  weekHistory,
} from '@/features/metrics/metrics';
import { parseDateString } from '@/features/week/dates';

export default function Metricas() {
  const { t, i18n } = useTranslation();
  const { household, members, active, isLoading } = useActiveMember();
  const [who, setWho] = useState<string | null>(null);
  const metrics = useQuery({
    queryKey: ['metrics', household?.id],
    queryFn: () => fetchMetrics(household?.id as string),
    enabled: !!household,
  });

  if (isLoading || !active || metrics.isPending) return <Loading />;
  const { weeks, ledger, assignments } = metrics.data ?? { weeks: [], ledger: [], assignments: [] };
  const memberId = who ?? active.id;
  const day = (v: string) =>
    parseDateString(v).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' });

  if (weeks.length === 0) {
    return (
      <Screen>
        <Text className="text-2xl font-bold text-ink">{t('metrics.title')}</Text>
        <Text className="text-base text-ink-soft">{t('metrics.empty')}</Text>
      </Screen>
    );
  }

  const bars = pointsByWeek(weeks, ledger, memberId);
  const max = Math.max(1, ...bars.map((b) => Math.abs(b.total)));
  const rate = completionRate(assignments, memberId);
  const top = topTasks(assignments, memberId);
  const ranking = compare(members, ledger, assignments);
  const history = weekHistory(weeks, ledger, memberId);

  return (
    <Screen>
      <Text className="text-2xl font-bold text-ink">{t('metrics.title')}</Text>
      <Segmented
        value={memberId}
        onChange={setWho}
        options={members
          .filter((m) => m.role !== 'child')
          .map((m) => ({ value: m.id, label: m.display_name }))}
      />

      <Card>
        <Text className="text-lg font-semibold text-ink">{t('metrics.pointsByWeek')}</Text>
        <View className="h-36 flex-row items-end gap-1" accessibilityRole="image">
          {bars.map((b) => (
            <View key={b.weekId} className="flex-1 items-center justify-end">
              <View
                className={`w-full rounded-t-md ${b.total < 0 ? 'bg-danger' : 'bg-brand'}`}
                style={{ height: Math.max(4, Math.round((Math.abs(b.total) / max) * 120)) }}
              />
            </View>
          ))}
        </View>
        <View className="flex-row justify-between">
          <Text className="text-xs text-ink-faint">{day(bars[0].start)}</Text>
          <Text className="text-xs text-ink-faint">{day(bars[bars.length - 1].start)}</Text>
        </View>
      </Card>

      <Card>
        <Text className="text-lg font-semibold text-ink">{t('metrics.completion')}</Text>
        <Text className="text-4xl font-bold text-ink">
          {rate === null ? '–' : `${Math.round(rate * 100)} %`}
        </Text>
        <Text className="text-sm text-ink-faint">{t('metrics.completionHint')}</Text>
        {top.length > 0 ? (
          <View className="mt-2 gap-1">
            <Text className="text-base font-semibold text-ink">{t('metrics.topTasks')}</Text>
            {top.map((r) => (
              <View key={r.name} className="flex-row justify-between">
                <Text className="text-base text-ink">
                  {r.icon ? `${r.icon} ` : ''}
                  {r.name}
                </Text>
                <Text className="text-base font-semibold text-ink">{r.times}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </Card>

      <Card>
        <Section id="metrics:compare" title={t('metrics.compare')}>
          {ranking.map((r) => (
            <View key={r.id} className="flex-row justify-between">
              <Text className="text-base text-ink">{r.name}</Text>
              <Text className="text-base font-semibold text-ink">
                {r.points} · {r.rate === null ? '–' : `${Math.round(r.rate * 100)} %`}
              </Text>
            </View>
          ))}
          <Text className="text-sm text-ink-faint">{t('metrics.compareHint')}</Text>
        </Section>
      </Card>

      <Card>
        <Section id="metrics:history" title={t('metrics.history')}>
          {history.map((h) => (
            <View key={h.weekId} className="flex-row items-center justify-between">
              <Text className="text-base text-ink">{day(h.start)}</Text>
              <Text className="text-sm text-ink-faint">
                {h.tasks}
                {h.penalty !== 0 ? ` ${h.penalty}` : ''}
                {h.bonus > 0 ? ` +${h.bonus}` : ''}
              </Text>
              <Text className="text-base font-semibold text-ink">{h.total}</Text>
            </View>
          ))}
        </Section>
      </Card>
    </Screen>
  );
}
