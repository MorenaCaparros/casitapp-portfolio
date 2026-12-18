import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Segmented } from '@/components/Segmented';
import { Loading } from '@/components/Loading';
import { Screen } from '@/components/Screen';
import { useActiveMember } from '@/features/household/hooks';
import { balanceOf } from '@/features/household/profiles';
import { useVouchers } from '@/features/rewards/hooks';
import { pendingVouchers } from '@/features/rewards/model';
import { RewardsCatalog } from '@/features/rewards/RewardsCatalog';
import { VouchersPanel } from '@/features/rewards/VouchersPanel';

/** Puntaje, recompensas para pedir y vales, juntos. */
export default function Premios() {
  const { t } = useTranslation();
  const { household, members, active, isChildMode, isLoading } = useActiveMember();
  const vouchers = useVouchers(household?.id);
  const [view, setView] = useState<'rewards' | 'vouchers'>('rewards');
  if (isLoading || !active) return <Loading />;
  const balance = balanceOf(members.find((m) => m.id === active.id) ?? members[0]);

  const pending = pendingVouchers(vouchers.data ?? [], active.id, !isChildMode);

  return (
    <Screen>
      <View className="gap-1 rounded-3xl bg-brand p-5">
        <Text className="text-sm font-medium text-on-brand opacity-80">
          {t('rewards.pointsOf', { name: active.display_name })}
        </Text>
        <Text className="text-5xl font-bold text-on-brand">{balance}</Text>
      </View>
      <Segmented
        value={view}
        onChange={setView}
        options={[
          { value: 'rewards', label: t('rewards.title') },
          {
            value: 'vouchers',
            label: pending > 0 ? `${t('vouchers.title')} (${pending})` : t('vouchers.title'),
          },
        ]}
      />
      {view === 'rewards' ? <RewardsCatalog /> : <VouchersPanel />}
    </Screen>
  );
}
