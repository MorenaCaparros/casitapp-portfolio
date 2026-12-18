import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { Choice } from '@/components/Choice';
import { ErrorText } from '@/components/ErrorText';
import { Loading } from '@/components/Loading';
import { Screen } from '@/components/Screen';
import { fetchUnlockMode, updateUnlockMode, type UnlockMode } from '@/features/household/api';
import { useActiveMember } from '@/features/household/hooks';
import { canManage } from '@/features/household/profiles';
import { getErrorMessage } from '@/lib/errors';

const MODES: UnlockMode[] = ['marked', 'reviewed', 'off'];

/** Reglas del hogar (solo el administrador). Por ahora: cómo se desbloquean las recompensas. */
export default function Rules() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { household, active, isChildMode, isLoading } = useActiveMember();
  const mode = useQuery({
    queryKey: ['unlock-mode', household?.id],
    queryFn: () => fetchUnlockMode(household?.id as string),
    enabled: !!household,
  });
  const change = useMutation({
    mutationFn: (value: UnlockMode) => updateUnlockMode(household?.id as string, value),
    // Se ve el cambio al instante; si la base no lo acepta vuelve a lo que había.
    onMutate: (value) => queryClient.setQueryData(['unlock-mode', household?.id], value),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['unlock-mode'] }),
        queryClient.invalidateQueries({ queryKey: ['reward-availability'] }),
      ]),
  });

  if (isLoading || mode.isPending) return <Loading />;
  if (!active || isChildMode || !canManage(active)) return <Redirect href="/home" />;

  return (
    <Screen>
      <Text className="text-lg font-semibold text-ink">{t('rules.unlockTitle')}</Text>
      <Text className="text-base text-ink-soft">{t('rules.unlockIntro')}</Text>
      <Choice
        value={mode.data ?? 'marked'}
        onChange={(value) => change.mutate(value)}
        options={MODES.map((value) => ({ value, label: t(`rules.modes.${value}`) }))}
      />
      <Text className="text-sm text-ink-faint">
        {t(`rules.modeHints.${mode.data ?? 'marked'}`)}
      </Text>
      <ErrorText message={change.isError ? getErrorMessage(change.error, t) : null} />
    </Screen>
  );
}
