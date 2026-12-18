import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { Loading } from '@/components/Loading';
import { Section } from '@/components/Section';
import { useActiveMember } from '@/features/household/hooks';
import {
  approveVoucher,
  cancelVoucher,
  rejectVoucher,
  markVoucherUsed,
  type Voucher,
} from '@/features/rewards/api';
import { useVouchers } from '@/features/rewards/hooks';
import { canApprove, canUse } from '@/features/rewards/model';
import { getErrorMessage } from '@/lib/errors';

export function VouchersPanel() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { me, household, members, active, isChildMode, isLoading } = useActiveMember();
  const vouchers = useVouchers(household?.id);

  const act = useMutation({
    mutationFn: (input: { kind: 'approve' | 'reject' | 'cancel' | 'use'; id: string }) => {
      if (input.kind === 'approve') return approveVoucher(input.id);
      if (input.kind === 'reject') return rejectVoucher(input.id);
      if (input.kind === 'cancel') return cancelVoucher(input.id);
      return markVoucherUsed(input.id);
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['vouchers'] }),
        queryClient.invalidateQueries({ queryKey: ['household-members'] }),
      ]),
  });

  if (isLoading || vouchers.isPending || !me || !active) return <Loading />;

  const adultCount = members.filter((m) => m.role === 'admin' || m.role === 'adult').length;
  const all = vouchers.data ?? [];
  const toApprove = isChildMode ? [] : all.filter((v) => v.status === 'requested');
  const own = all.filter((v) => v.requested_by === active.id);
  const mine = own.filter((v) => v.status === 'requested' || v.status === 'approved');
  const past = own.filter((v) => v.status !== 'requested' && v.status !== 'approved');

  const name = (v: Voucher) => `${v.rewards?.icon ?? '🎁'} ${v.rewards?.name ?? ''}`;

  return (
    <View className="gap-5">
      <ErrorText message={act.isError ? getErrorMessage(act.error, t) : null} />

      {!isChildMode ? (
        <View className="gap-3">
          <Text className="text-lg font-semibold text-ink">{t('vouchers.toApprove')}</Text>
          {toApprove.length === 0 ? (
            <Text className="text-base text-ink-soft">{t('vouchers.noneToApprove')}</Text>
          ) : null}
          {toApprove.map((v) => {
            const allowed = canApprove({
              meRole: me.role,
              meId: me.id,
              requestedBy: v.requested_by,
              adultCount,
            });
            return (
              <View key={v.id} className="gap-2 rounded-2xl bg-warn-soft p-3">
                <View className="flex-row items-center gap-3">
                  {v.requester ? <Avatar member={v.requester} size={36} /> : null}
                  <View className="flex-1">
                    <Text className="text-base font-semibold text-warn-ink">{name(v)}</Text>
                    <Text className="text-sm text-warn-ink">
                      {t('vouchers.requestedBy', { name: v.requester?.display_name })} ·{' '}
                      {t('rewards.costShort', { count: v.cost_snapshot })}
                    </Text>
                  </View>
                </View>
                {allowed ? (
                  <View className="flex-row gap-2">
                    <View className="flex-1">
                      <Button
                        title={t('vouchers.approve')}
                        accessibilityLabel={`${t('vouchers.approve')}: ${v.rewards?.name ?? ''}`}
                        onPress={() => act.mutate({ kind: 'approve', id: v.id })}
                        loading={act.isPending}
                      />
                    </View>
                    <View className="flex-1">
                      <Button
                        title={t('vouchers.reject')}
                        accessibilityLabel={`${t('vouchers.reject')}: ${v.rewards?.name ?? ''}`}
                        variant="secondary"
                        onPress={() => act.mutate({ kind: 'reject', id: v.id })}
                        loading={act.isPending}
                      />
                    </View>
                  </View>
                ) : (
                  <Text className="text-sm text-warn-ink">{t('vouchers.ownNeedsOther')}</Text>
                )}
              </View>
            );
          })}
        </View>
      ) : null}

      <View className="gap-3">
        <Text className="text-lg font-semibold text-ink">
          {t('vouchers.mine', { name: active.display_name })}
        </Text>
        {own.length === 0 ? (
          <Text className="text-base text-ink-soft">{t('vouchers.empty')}</Text>
        ) : null}
        {mine.map((v) => {
          const usable =
            !isChildMode &&
            canUse({
              meRole: me.role,
              meId: me.id,
              requestedBy: v.requested_by,
              status: v.status,
            });
          return (
            <View key={v.id} className="gap-2 rounded-2xl border border-line p-3">
              <View className="flex-row items-center justify-between gap-3">
                <Text className="flex-1 text-base font-semibold text-ink">{name(v)}</Text>
                <Text className="text-sm font-medium text-ink-soft">
                  {t(`vouchers.status.${v.status}`)}
                </Text>
              </View>
              {v.status === 'requested' ? (
                <Button
                  title={t('vouchers.cancel')}
                  variant="secondary"
                  accessibilityLabel={`${t('vouchers.cancel')}: ${v.rewards?.name ?? ''}`}
                  onPress={() => act.mutate({ kind: 'cancel', id: v.id })}
                  loading={act.isPending}
                />
              ) : null}
              {v.status === 'approved' && usable ? (
                <Button
                  title={t('vouchers.use')}
                  accessibilityLabel={`${t('vouchers.use')}: ${v.rewards?.name ?? ''}`}
                  onPress={() => act.mutate({ kind: 'use', id: v.id })}
                  loading={act.isPending}
                />
              ) : null}
              {v.status === 'approved' && isChildMode ? (
                <Text className="text-sm text-ink-faint">{t('vouchers.askAdult')}</Text>
              ) : null}
            </View>
          );
        })}
        {past.length > 0 ? (
          <Section id="vouchers:past" title={t('vouchers.past')} hint={`${past.length}`}>
            {past.map((v) => (
              <View key={v.id} className="flex-row items-center justify-between gap-3 px-1">
                <Text className="flex-1 text-sm text-ink-soft">{name(v)}</Text>
                <Text className="text-sm text-ink-faint">{t(`vouchers.status.${v.status}`)}</Text>
              </View>
            ))}
          </Section>
        ) : null}
      </View>
    </View>
  );
}
