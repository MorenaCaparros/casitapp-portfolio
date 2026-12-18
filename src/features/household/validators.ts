import type { Member } from '@/features/household/api';

export type ValidatorLink = { member_id: string; validator_member_id: string };

/** Quién puede revisar a `member`: cualquiera con cuenta o adolescente, menos él mismo. Los niños no revisan. */
export function validatorCandidates<T extends Pick<Member, 'id' | 'role'>>(
  members: T[],
  member: Pick<Member, 'id'>,
): T[] {
  return members.filter((m) => m.id !== member.id && m.role !== 'child');
}

export function isValidator(
  links: ValidatorLink[],
  memberId: string,
  validatorId: string,
): boolean {
  return links.some((l) => l.member_id === memberId && l.validator_member_id === validatorId);
}
