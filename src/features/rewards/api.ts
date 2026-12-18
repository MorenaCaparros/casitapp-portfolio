import type { RewardCategory } from '@/features/categories/categories';
import type { BonusTier } from '@/features/rewards/model';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

type Tables = Database['public']['Tables'];
export type Reward = Tables['rewards']['Row'];
export type Voucher = Tables['vouchers']['Row'] & {
  rewards: Pick<Reward, 'name' | 'icon'> | null;
  requester: { id: string; display_name: string; color: string | null } | null;
};

export type RewardInput = {
  name: string;
  icon: string | null;
  cost: number;
  audience: Database['public']['Enums']['reward_audience'];
  is_shared: boolean;
  active: boolean;
  category: RewardCategory;
  unlock_requires: 'none' | 'daily' | 'weekly';
  unlock_scope: 'me' | 'all';
  limit_period: 'day' | 'week' | 'month' | null;
};

export async function fetchRewards(
  householdId: string,
  includeInactive = false,
): Promise<Reward[]> {
  let query = supabase.from('rewards').select('*').eq('household_id', householdId);
  if (!includeInactive) query = query.eq('active', true);
  const { data, error } = await query.order('cost').order('name');
  if (error) throw error;
  return data;
}

export async function fetchReward(id: string): Promise<Reward | null> {
  const { data, error } = await supabase.from('rewards').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function createReward(householdId: string, input: RewardInput) {
  const { error } = await supabase.from('rewards').insert({ household_id: householdId, ...input });
  if (error) throw error;
}

export async function updateReward(id: string, input: RewardInput) {
  const { error } = await supabase.from('rewards').update(input).eq('id', id);
  if (error) throw error;
}

export async function fetchVouchers(householdId: string): Promise<Voucher[]> {
  const { data, error } = await supabase
    .from('vouchers')
    .select('*, rewards(name, icon), requester:members!requested_by(id, display_name, color)')
    .eq('household_id', householdId)
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) throw error;
  return data as Voucher[];
}

export async function requestVoucher(rewardId: string, memberId: string, clientId?: string) {
  const { data, error } = await supabase.rpc('request_voucher', {
    p_reward_id: rewardId,
    p_member_id: memberId,
    p_client_id: clientId,
  });
  if (error) throw error;
  return data;
}

async function voucherAction(
  name: 'approve_voucher' | 'reject_voucher' | 'cancel_voucher' | 'use_voucher',
  id: string,
) {
  const { error } = await supabase.rpc(name, { p_voucher_id: id });
  if (error) throw error;
}
export const approveVoucher = (id: string) => voucherAction('approve_voucher', id);
export const rejectVoucher = (id: string) => voucherAction('reject_voucher', id);
export const cancelVoucher = (id: string) => voucherAction('cancel_voucher', id);
export const markVoucherUsed = (id: string) => voucherAction('use_voucher', id);

export async function fetchStreak(memberId: string) {
  const { data, error } = await supabase
    .from('member_streaks')
    .select('current_weeks, best_weeks')
    .eq('member_id', memberId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchBonusTiers(householdId: string): Promise<BonusTier[]> {
  const { data, error } = await supabase
    .from('streak_bonus_tiers')
    .select('weeks, bonus_pct')
    .eq('household_id', householdId)
    .order('weeks');
  if (error) throw error;
  return data;
}

export async function deleteReward(id: string) {
  const { error } = await supabase.from('rewards').delete().eq('id', id);
  if (error) throw error;
}

/** Qué recompensas están bloqueadas para esta persona y por qué (el servidor vuelve a controlarlo al pedir). */
export async function fetchRewardAvailability(memberId: string) {
  const { data, error } = await supabase.rpc('reward_availability', { p_member_id: memberId });
  if (error) throw error;
  return data ?? [];
}
