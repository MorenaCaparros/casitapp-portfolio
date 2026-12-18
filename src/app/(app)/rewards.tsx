import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Loading } from '@/components/Loading';
import { Screen } from '@/components/Screen';
import { useActiveMember } from '@/features/household/hooks';
import { balanceOf } from '@/features/household/profiles';
import { RewardsCatalog } from '@/features/rewards/RewardsCatalog';

// Ruta suelta del catálogo (la pestaña Premios lo muestra junto a los vales).
export default function Rewards() {
  const { t } = useTranslation();
  const { members, active, isLoading } = useActiveMember();
  if (isLoading || !active) return <Loading />;
  const balance = balanceOf(members.find((m) => m.id === active.id) ?? members[0]);

  return (
    <Screen>
      <View className="items-center rounded-2xl bg-brand-soft p-4">
        <Text className="text-base font-semibold text-brand-ink">
          {t('rewards.balanceFor', { name: active.display_name, count: balance })}
        </Text>
      </View>
      <RewardsCatalog />
    </Screen>
  );
}
