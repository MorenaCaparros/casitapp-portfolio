import type { TFunction } from 'i18next';

import type { Database } from '@/types/database';

type Enums = Database['public']['Enums'];
export type RewardAudience = Enums['reward_audience'];
export type VoucherStatus = Enums['voucher_status'];
export type MemberRole = Enums['member_role'];

/** "Adultos" = admin y adulto; "niños" = niño y adolescente (decisión 3 de la etapa 2). */
export function audienceAllows(audience: RewardAudience, role: MemberRole): boolean {
  if (audience === 'all') return true;
  const isAdult = role === 'admin' || role === 'adult';
  return audience === 'adults' ? isAdult : !isAdult;
}

export function missingPoints(cost: number, balance: number): number {
  return Math.max(cost - balance, 0);
}

/** Pista para mostrar el botón; la base vuelve a verificar todo. */
export function canApprove(input: {
  meRole: MemberRole;
  meId: string;
  requestedBy: string;
  adultCount: number;
}): boolean {
  if (input.meRole !== 'admin' && input.meRole !== 'adult') return false;
  if (input.requestedBy === input.meId) return input.adultCount <= 1;
  return true;
}

export function canUse(input: {
  meRole: MemberRole;
  meId: string;
  requestedBy: string;
  status: VoucherStatus;
}): boolean {
  if (input.status !== 'approved') return false;
  if (input.meRole === 'admin' || input.meRole === 'adult') return true;
  return input.meRole === 'teen' && input.requestedBy === input.meId;
}

export type BonusTier = { weeks: number; bonus_pct: number };

/** Bonus que daría la próxima semana perfecta (el último tramo es el tope). */
export function nextBonus(currentWeeks: number, tiers: BonusTier[]): number {
  const next = currentWeeks + 1;
  const reached = tiers.filter((t) => t.weeks <= next).sort((a, b) => b.weeks - a.weeks)[0];
  return reached?.bonus_pct ?? 0;
}

export type UnlockRequires = 'none' | 'daily' | 'weekly';
export type UnlockScope = 'me' | 'all';
export type LimitPeriod = 'day' | 'week' | 'month';

export type RewardLock = {
  reward_id: string;
  reason: string | null;
  missing: number;
  who: string | null;
};

/** Orden y nombre de los grupos del catálogo: lo de todos los días primero. */
export const PERIOD_ORDER: (LimitPeriod | 'none')[] = ['day', 'week', 'month', 'none'];

export function groupByPeriod<T extends { limit_period: string | null }>(items: T[]) {
  return PERIOD_ORDER.map((period) => ({
    period,
    items: items.filter((i) => (i.limit_period ?? 'none') === period),
  })).filter((g) => g.items.length > 0);
}

/** Texto del candado según el motivo que devuelve el servidor. */
export function lockText(
  t: TFunction,
  lock: { reason: string | null; missing: number; who: string | null } | undefined,
): string {
  if (!lock?.reason) return '';
  return t(`rewards.lock.${lock.reason}`, { count: lock.missing, who: lock.who ?? '' });
}

/** Vales que piden atención: los que hay para aprobar y los míos aprobados sin usar. */
export function pendingVouchers(
  vouchers: { status: string; requested_by: string }[],
  memberId: string,
  canApproveAny: boolean,
): number {
  return vouchers.filter(
    (v) =>
      (v.status === 'requested' && canApproveAny) ||
      (v.status === 'approved' && v.requested_by === memberId),
  ).length;
}
