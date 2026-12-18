import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { actionQueue } from '@/lib/actions';
import { useQueueSnapshot } from '@/features/offline/sync';
import { useIsOnline } from '@/lib/network';

/** Sin conexión + acciones esperando + avisos de lo que el servidor no aceptó. */
export function OfflineBanner() {
  const { t } = useTranslation();
  const online = useIsOnline();
  const { pending, failures } = useQueueSnapshot();

  if (online && pending === 0 && failures.length === 0) return null;

  return (
    <View className="gap-2">
      {!online ? (
        <Text accessibilityRole="alert" className="rounded-xl bg-muted px-4 py-3 text-sm text-ink">
          {t('offline.banner')}
        </Text>
      ) : null}
      {pending > 0 ? (
        <Text className="rounded-xl bg-brand-soft px-4 py-3 text-sm text-brand-ink">
          {t('offline.pending', { count: pending })}
        </Text>
      ) : null}
      {failures.map((failure) => (
        <View key={failure.id} className="gap-1 rounded-xl bg-danger-soft px-4 py-3">
          <Text className="text-sm text-danger-ink">{failure.message}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('offline.dismiss')}: ${failure.message}`}
            onPress={() => actionQueue.dismissFailure(failure.id)}
            className="min-h-11 justify-center"
          >
            <Text className="text-sm font-semibold text-danger-ink">{t('offline.dismiss')}</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}
