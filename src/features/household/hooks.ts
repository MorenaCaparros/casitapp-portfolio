import { useQuery } from '@tanstack/react-query';

import {
  fetchHouseholdMembers,
  fetchMembership,
  hasPin,
  type MemberWithBalance,
} from '@/features/household/api';
import { useProfileStore } from '@/stores/profile';
import { useSessionStore } from '@/stores/session';

export function useMembership() {
  const userId = useSessionStore((s) => s.session?.user.id);
  return useQuery({
    queryKey: ['membership', userId],
    queryFn: () => fetchMembership(userId as string),
    enabled: !!userId,
  });
}

export function useHouseholdMembers(householdId: string | undefined) {
  return useQuery({
    queryKey: ['household-members', householdId],
    queryFn: () => fetchHouseholdMembers(householdId as string),
    enabled: !!householdId,
  });
}

export function useHasPin() {
  const userId = useSessionStore((s) => s.session?.user.id);
  return useQuery({ queryKey: ['has-pin', userId], queryFn: hasPin, enabled: !!userId });
}

/** Quién soy (la cuenta), quién está usando el celular ahora y los miembros del hogar. */
export function useActiveMember() {
  const membership = useMembership();
  const me = membership.data ?? null;
  const members = useHouseholdMembers(me?.household_id);
  const activeMemberId = useProfileStore((s) => s.activeMemberId);

  const list: MemberWithBalance[] = members.data ?? [];
  const active = list.find((m) => m.id === activeMemberId) ?? list.find((m) => m.id === me?.id);
  return {
    me,
    household: me?.households ?? null,
    members: list,
    active: active ?? null,
    isChildMode: !!me && !!active && active.id !== me.id,
    isLoading: membership.isPending || members.isPending,
  };
}
