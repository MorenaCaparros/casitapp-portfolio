import { supabase } from '@/lib/supabase';

type SideEmbed = {
  member_id: string;
  quota: number;
  tasks: { name: string; icon: string | null } | null;
  members: { display_name: string } | null;
};

export type PendingSwap = {
  id: string;
  week_id: string;
  proposed_by: string | null;
  from: SideEmbed | null;
  to: SideEmbed | null;
};

const SIDE = 'member_id, quota, tasks(name, icon), members(display_name)';

export async function fetchPendingSwaps(weekId: string): Promise<PendingSwap[]> {
  const { data, error } = await supabase
    .from('task_swaps')
    .select(
      `id, week_id, from:week_assignments!from_assignment_id(${SIDE}), to:week_assignments!to_assignment_id(${SIDE})`,
    )
    .eq('week_id', weekId)
    .eq('status', 'pending');
  if (error) throw error;
  return data as unknown as PendingSwap[];
}

export async function proposeSwap(fromAssignmentId: string, toAssignmentId: string) {
  const { data, error } = await supabase.rpc('propose_swap', {
    p_from_assignment_id: fromAssignmentId,
    p_to_assignment_id: toAssignmentId,
  });
  if (error) throw error;
  return data;
}

export async function respondSwap(swapId: string, accept: boolean) {
  const { error } = await supabase.rpc('respond_swap', { p_swap_id: swapId, p_accept: accept });
  if (error) throw error;
}
