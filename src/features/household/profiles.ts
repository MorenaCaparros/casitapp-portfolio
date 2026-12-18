import type { Member, MemberWithBalance } from '@/features/household/api';
import { avatarColors } from '@/theme/palette';

export const PROFILE_COLORS = avatarColors;

/** Color de la persona; si no tiene, uno estable a partir de su id. */
export function colorFor(member: Pick<Member, 'id' | 'color'>): string {
  if (member.color) return member.color;
  let hash = 0;
  for (const char of member.id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return PROFILE_COLORS[hash % PROFILE_COLORS.length];
}

export function initialOf(name: string): string {
  return name.trim().charAt(0).toUpperCase() || '?';
}

export function balanceOf(member: MemberWithBalance): number {
  const balances = member.member_balances;
  if (!balances) return 0;
  return Array.isArray(balances) ? (balances[0]?.balance ?? 0) : balances.balance;
}

/**
 * Perfiles que se pueden usar desde este celular: el mío y los que no tienen cuenta (niños y
 * adolescentes sin cuenta). Los otros adultos usan su propio celular.
 */
export function switchableProfiles<T extends Member>(members: T[], me: Member): T[] {
  return members.filter((m) => m.id === me.id || (m.user_id === null && m.removed_at === null));
}

/** Los niños no tienen cuenta: no pueden administrar nada, ni sus perfiles ni los de otros. */
export function canManage(active: Pick<Member, 'role'>): boolean {
  return active.role === 'admin';
}
