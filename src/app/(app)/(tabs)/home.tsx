import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { IconButton } from '@/components/IconButton';
import { Loading } from '@/components/Loading';
import { Screen } from '@/components/Screen';
import { useActiveMember } from '@/features/household/hooks';
import { balanceOf } from '@/features/household/profiles';
import { OfflineBanner } from '@/features/offline/OfflineBanner';
import { StreakCard } from '@/features/rewards/StreakCard';
import { ReviewsSection } from '@/features/week/ReviewsSection';
import { WeekSummary } from '@/features/week/WeekSummary';

export default function Home() {
  const { t } = useTranslation();
  const router = useRouter();
  const { me, household, members, active, isChildMode, isLoading } = useActiveMember();

  if (isLoading || !me || !active) return <Loading />;

  const balance = balanceOf(members.find((m) => m.id === active.id) ?? members[0]);

  return (
    <Screen>
      <View className="flex-row items-center gap-3">
        <Avatar member={active} size={52} />
        <View className="flex-1">
          <Text className="text-2xl font-bold text-ink">
            {t('home.greeting', { name: active.display_name })}
          </Text>
          <Text className="text-base text-ink-soft">{household?.name}</Text>
        </View>
        {!isChildMode ? (
          <IconButton
            icon="⚙️"
            label={t('home.settings')}
            onPress={() => router.push('/settings')}
          />
        ) : null}
      </View>

      <OfflineBanner />

      {isChildMode ? (
        <Card className="bg-warn-soft">
          <Text className="text-base font-medium text-warn-ink">
            {t('home.childMode', { name: active.display_name })}
          </Text>
          <Button
            title={t('home.backToMe')}
            variant="secondary"
            onPress={() => router.push('/profiles')}
          />
        </Card>
      ) : null}

      <View className="gap-3 rounded-3xl bg-brand p-5">
        <View className="flex-row items-end justify-between">
          <View>
            <Text className="text-sm font-medium text-on-brand opacity-80">
              {t('home.pointsLabel')}
            </Text>
            <Text
              accessibilityLabel={t('home.points', { count: balance })}
              className="text-5xl font-bold text-on-brand"
            >
              {balance}
            </Text>
          </View>
          <Text className="text-base font-semibold text-on-brand opacity-90">
            {t('home.points', { count: balance }).replace(/^\d+\s/, '')}
          </Text>
        </View>
        {household ? <StreakCard memberId={active.id} householdId={household.id} /> : null}
      </View>

      {!isChildMode ? <ReviewsSection myMemberId={me.id} /> : null}

      {household ? <WeekSummary householdId={household.id} memberId={active.id} /> : null}
    </Screen>
  );
}
