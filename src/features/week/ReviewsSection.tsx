import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { parseDateString } from '@/features/week/dates';
import { usePendingReviews } from '@/features/week/hooks';

/** "Revisá la semana de X": las revisiones pendientes de las que soy validador. */
export function ReviewsSection({ myMemberId }: { myMemberId: string }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const reviews = usePendingReviews(myMemberId);

  if (!reviews.data || reviews.data.length === 0) return null;

  const day = (value: string) =>
    parseDateString(value).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' });

  return (
    <View className="gap-3">
      <Text className="text-lg font-semibold text-ink">{t('reviews.pendingTitle')}</Text>
      {reviews.data.map((review) =>
        review.member ? (
          <Pressable
            key={review.id}
            accessibilityRole="button"
            accessibilityLabel={t('reviews.card', { name: review.member.display_name })}
            onPress={() => router.push({ pathname: '/review', params: { id: review.id } })}
            className="min-h-16 flex-row items-center gap-3 rounded-2xl bg-warn-soft p-3 active:opacity-80"
          >
            <Avatar member={review.member} size={44} />
            <View className="flex-1">
              <Text className="text-base font-semibold text-warn-ink">
                {t('reviews.card', { name: review.member.display_name })}
              </Text>
              {review.weeks ? (
                <Text className="text-sm text-warn-ink">
                  {t('reviews.cardHint', {
                    start: day(review.weeks.start_date),
                    end: day(review.weeks.end_date),
                  })}
                </Text>
              ) : null}
            </View>
          </Pressable>
        ) : null,
      )}
    </View>
  );
}
