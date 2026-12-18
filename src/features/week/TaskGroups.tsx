import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Section } from '@/components/Section';
import { groupByCategory, TASK_CATEGORIES } from '@/features/categories/categories';
import { groupPending, openByDefault, type GroupLine } from '@/features/week/progress';

type Line = GroupLine & {
  id: string;
  priority: boolean;
  tasks: { category?: string | null } | null;
};

/** Las prioritarias siempre a la vista; el resto en secciones por categoría. */
export function TaskGroups<T extends Line>({
  scope,
  lines,
  dayNumber,
  forceOpen,
  renderLine,
}: {
  /** Para recordar por separado lo abierto en "Mías" y en las de otra persona. */
  scope: string;
  lines: T[];
  dayNumber: number;
  forceOpen?: boolean;
  renderLine: (line: T) => ReactNode;
}) {
  const { t } = useTranslation();
  const priority = lines.filter((l) => l.priority);
  const groups = groupByCategory(
    lines.filter((l) => !l.priority),
    TASK_CATEGORIES,
    (l) => l.tasks?.category,
  );
  const defaults = openByDefault(
    groups.map((g) => g.items),
    dayNumber,
  );
  const rows = (items: T[]) => (
    <View className="gap-2">
      {items.map((line) => (
        <Fragment key={line.id}>{renderLine(line)}</Fragment>
      ))}
    </View>
  );

  return (
    <View className="gap-2">
      {priority.length > 0 ? (
        <View className="gap-2">
          <Text className="text-base font-semibold text-danger-ink">{t('week.priorities')}</Text>
          {rows(priority)}
        </View>
      ) : null}
      {groups.map((group, index) => {
        const pending = groupPending(group.items);
        return (
          <Section
            key={group.category}
            id={`${scope}:${group.category}`}
            title={t(`categories.task.${group.category}`)}
            hint={pending > 0 ? t('week.pending', { count: pending }) : '✓'}
            defaultOpen={defaults[index]}
            forceOpen={forceOpen}
          >
            {rows(group.items)}
          </Section>
        );
      })}
    </View>
  );
}
