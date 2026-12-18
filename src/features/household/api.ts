import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

type Tables = Database['public']['Tables'];
export type Member = Tables['members']['Row'];
export type Household = Tables['households']['Row'];
export type HouseholdTemplate = Database['public']['Enums']['household_template'];
export type MemberRole = Database['public']['Enums']['member_role'];

export type Membership = Member & { households: Household | null };
export type MemberWithBalance = Member & {
  member_balances: { balance: number } | { balance: number }[] | null;
};

/** Mi perfil en el hogar donde estoy (null si todavía no tengo hogar). */
export async function fetchMembership(userId: string): Promise<Membership | null> {
  const { data, error } = await supabase
    .from('members')
    .select('*, households(*)')
    .eq('user_id', userId)
    .is('removed_at', null)
    .maybeSingle();
  if (error) throw error;
  return data as Membership | null;
}

export async function fetchHouseholdMembers(householdId: string): Promise<MemberWithBalance[]> {
  const { data, error } = await supabase
    .from('members')
    .select('*, member_balances(balance)')
    .eq('household_id', householdId)
    .is('removed_at', null)
    .order('created_at');
  if (error) throw error;
  return data as MemberWithBalance[];
}

export async function createHousehold(input: {
  name: string;
  template: HouseholdTemplate;
  timezone: string;
  displayName: string;
  /** Cargar las tareas y recompensas sugeridas (por defecto sí). */
  withDefaults?: boolean;
}) {
  const { data, error } = await supabase.rpc('create_household', {
    p_name: input.name.trim(),
    p_template: input.template,
    p_timezone: input.timezone,
    p_display_name: input.displayName.trim(),
    p_with_defaults: input.withDefaults ?? true,
  });
  if (error) throw error;
  return data;
}

/** Agrega las tareas y recompensas sugeridas que falten (administrador). Devuelve cuántas agregó. */
export async function loadDefaultCatalog(householdId: string): Promise<number> {
  const { data, error } = await supabase.rpc('load_default_catalog', {
    p_household_id: householdId,
  });
  if (error) throw error;
  return data;
}

export async function acceptInvitation(input: { code: string; displayName: string }) {
  const { data, error } = await supabase.rpc('accept_invitation', {
    p_code: input.code,
    p_display_name: input.displayName.trim(),
  });
  if (error) throw error;
  return data;
}

export async function createInvitation(input: {
  householdId: string;
  role: 'adult' | 'teen';
  targetMemberId?: string;
}) {
  const { data, error } = await supabase
    .from('invitations')
    .insert({
      household_id: input.householdId,
      role: input.role,
      target_member_id: input.targetMemberId,
    })
    .select('code, expires_at')
    .single();
  if (error) throw error;
  return data;
}

export async function addProfile(input: {
  householdId: string;
  displayName: string;
  role: 'child' | 'teen';
  color: string;
}) {
  const { error } = await supabase.from('members').insert({
    household_id: input.householdId,
    display_name: input.displayName.trim(),
    role: input.role,
    color: input.color,
  });
  if (error) throw error;
}

export async function hasPin(): Promise<boolean> {
  const { data, error } = await supabase.rpc('has_pin');
  if (error) throw error;
  return data;
}

export async function setPin(pin: string) {
  const { error } = await supabase.rpc('set_pin', { p_pin: pin });
  if (error) throw error;
}

export async function verifyPin(memberId: string, pin: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('verify_pin', { p_member_id: memberId, p_pin: pin });
  if (error) throw error;
  return data;
}

export async function fetchValidators(householdId: string) {
  const { data, error } = await supabase
    .from('member_validators')
    .select('member_id, validator_member_id, members!member_id(household_id)')
    .eq('members.household_id', householdId);
  if (error) throw error;
  return (data ?? [])
    .filter((row) => row.members)
    .map((row) => ({ member_id: row.member_id, validator_member_id: row.validator_member_id }));
}

export async function addValidator(memberId: string, validatorId: string) {
  const { error } = await supabase
    .from('member_validators')
    .insert({ member_id: memberId, validator_member_id: validatorId });
  if (error) throw error;
}

export async function removeValidator(memberId: string, validatorId: string) {
  const { error } = await supabase
    .from('member_validators')
    .delete()
    .eq('member_id', memberId)
    .eq('validator_member_id', validatorId);
  if (error) throw error;
}

/**
 * Cambiar el rol de una persona (administrador). Solo entre `admin` y `adult`: los niños no tienen cuenta y
 * un adolescente no pasa a adulto desde acá. La base impide quedarse sin administrador.
 */
export async function updateMemberRole(memberId: string, role: 'admin' | 'adult') {
  const { error } = await supabase.from('members').update({ role }).eq('id', memberId);
  if (error) throw error;
}

export type UnlockMode = 'marked' | 'reviewed' | 'off';

export async function fetchUnlockMode(householdId: string): Promise<UnlockMode> {
  const { data, error } = await supabase
    .from('household_rules')
    .select('unlock_mode')
    .eq('household_id', householdId)
    .single();
  if (error) throw error;
  return data.unlock_mode as UnlockMode;
}

/** Cómo se desbloquean las recompensas (solo el administrador; la base lo verifica). */
export async function updateUnlockMode(householdId: string, mode: UnlockMode) {
  const { error } = await supabase
    .from('household_rules')
    .update({ unlock_mode: mode })
    .eq('household_id', householdId);
  if (error) throw error;
}
