import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

export type AvailabilityMode = Database['public']['Enums']['availability_mode'];

export async function fetchModes(weekId: string) {
  const { data, error } = await supabase
    .from('member_week_modes')
    .select('member_id, mode')
    .eq('week_id', weekId);
  if (error) throw error;
  return data;
}

/** `mode = null` vuelve al modo normal. Pasar a ausente reparte de inmediato las tareas entre los demás. */
export async function setAvailability(
  memberId: string,
  weekId: string,
  mode: AvailabilityMode | null,
) {
  const { error } = await supabase.rpc('set_availability', {
    p_member_id: memberId,
    p_week_id: weekId,
    p_mode: mode as AvailabilityMode,
  });
  if (error) throw error;
}
