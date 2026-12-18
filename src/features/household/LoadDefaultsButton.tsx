import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { loadDefaultCatalog } from '@/features/household/api';
import { getErrorMessage } from '@/lib/errors';

/** Para hogares que arrancaron vacíos: agrega las tareas y recompensas sugeridas (sin duplicar ni pisar cambios). */
export function LoadDefaultsButton({ householdId }: { householdId: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const load = useMutation({
    mutationFn: () => loadDefaultCatalog(householdId),
    onSuccess: () =>
      Promise.all(
        ['tasks', 'free-tasks', 'rewards'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });

  return (
    <View className="gap-3 rounded-3xl bg-brand-soft p-4">
      <Text className="text-base font-semibold text-brand-ink">{t('defaults.title')}</Text>
      <Text className="text-sm text-brand-ink">{t('defaults.hint')}</Text>
      <ErrorText message={load.isError ? getErrorMessage(load.error, t) : null} />
      {load.isSuccess ? (
        <Text className="text-sm font-medium text-brand-ink">
          {t('defaults.done', { count: load.data })}
        </Text>
      ) : null}
      <Button title={t('defaults.load')} onPress={() => load.mutate()} loading={load.isPending} />
    </View>
  );
}
