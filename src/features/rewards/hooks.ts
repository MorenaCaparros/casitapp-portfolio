import { useQuery } from '@tanstack/react-query';

import {
  fetchBonusTiers,
  fetchRewardAvailability,
  fetchRewards,
  fetchStreak,
  fetchVouchers,
} from '@/features/rewards/api';

export function useRewards(householdId: string | undefined, includeInactive = false) {
  return useQuery({
    queryKey: ['rewards', householdId, includeInactive],
    queryFn: () => fetchRewards(householdId as string, includeInactive),
    enabled: !!householdId,
  });
}

export function useVouchers(householdId: string | undefined) {
  return useQuery({
    queryKey: ['vouchers', householdId],
    queryFn: () => fetchVouchers(householdId as string),
    enabled: !!householdId,
  });
}

export function useStreak(memberId: string | undefined) {
  return useQuery({
    queryKey: ['streak', memberId],
    queryFn: () => fetchStreak(memberId as string),
    enabled: !!memberId,
  });
}

export function useBonusTiers(householdId: string | undefined) {
  return useQuery({
    queryKey: ['bonus-tiers', householdId],
    queryFn: () => fetchBonusTiers(householdId as string),
    enabled: !!householdId,
  });
}

export function useRewardAvailability(memberId: string | undefined) {
  return useQuery({
    queryKey: ['reward-availability', memberId],
    queryFn: () => fetchRewardAvailability(memberId as string),
    enabled: !!memberId,
    // Cambia con cada tarea marcada (en este y en el otro celular): se vuelve a pedir al volver a la pantalla.
    staleTime: 0,
  });
}
