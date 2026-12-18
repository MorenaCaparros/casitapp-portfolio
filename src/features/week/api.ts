import { ConflictError } from '@/lib/conflict';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

type Tables = Database['public']['Tables'];
export type Week = Tables['weeks']['Row'];
export type TaskRow = Tables['tasks']['Row'];

export type AssignmentWithTask = Tables['week_assignments']['Row'] & {
  tasks: Pick<TaskRow, 'name' | 'icon' | 'effort' | 'kind' | 'category'> | null;
};

export type PendingReview = Tables['week_reviews']['Row'] & {
  weeks: Pick<Week, 'start_date' | 'end_date' | 'status'> | null;
  member: { id: string; display_name: string; color: string | null } | null;
};

/** Semana en curso: la más nueva que ya empezó. */
export async function fetchCurrentWeek(householdId: string, today: string): Promise<Week | null> {
  const { data, error } = await supabase
    .from('weeks')
    .select('*')
    .eq('household_id', householdId)
    .lte('start_date', today)
    .order('start_date', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchWeekAssignments(weekId: string): Promise<AssignmentWithTask[]> {
  const { data, error } = await supabase
    .from('week_assignments')
    .select('*, tasks(name, icon, effort, kind, category)')
    .eq('week_id', weekId);
  if (error) throw error;
  return data as AssignmentWithTask[];
}

export async function fetchFreeTasks(householdId: string): Promise<TaskRow[]> {
  const { data, error } = await supabase
    .from('tasks')
    .select('*')
    .eq('household_id', householdId)
    .eq('kind', 'free')
    .eq('active', true)
    .order('name');
  if (error) throw error;
  return data;
}

export async function generateWeek(householdId: string, startDate: string) {
  const { data, error } = await supabase.rpc('generate_week', {
    p_household_id: householdId,
    p_start_date: startDate,
  });
  if (error) throw error;
  return data;
}

export async function takeFreeTask(input: {
  taskId: string;
  memberId: string;
  times?: number;
  /** Id de la acción: reenviarla con el mismo id no la repite. */
  clientId?: string;
}) {
  const { data, error } = await supabase.rpc('take_free_task', {
    p_task_id: input.taskId,
    p_member_id: input.memberId,
    p_times: input.times ?? 1,
    p_client_id: input.clientId,
  });
  if (error) throw error;
  return data;
}

/** Recordatorio propio: cuántas veces ya hizo la tarea. No cambia puntos. */
export async function setSelfDone(assignmentId: string, value: number) {
  const { data, error } = await supabase
    .from('week_assignments')
    .update({ self_done_count: value })
    .eq('id', assignmentId)
    .select('id');
  if (error) throw error;
  // Si la semana ya se cerró (o la tarea cambió de dueño) la política no deja tocar la fila y no hay error.
  if (!data || data.length === 0) throw new ConflictError();
}

/** Revisiones pendientes de las que soy validador (la base vuelve a verificarlo al confirmar). */
export async function fetchPendingReviews(myMemberId: string): Promise<PendingReview[]> {
  const { data: validated, error: vError } = await supabase
    .from('member_validators')
    .select('member_id')
    .eq('validator_member_id', myMemberId);
  if (vError) throw vError;
  const ids = (validated ?? []).map((v) => v.member_id);
  if (ids.length === 0) return [];

  const { data, error } = await supabase
    .from('week_reviews')
    .select(
      '*, weeks(start_date, end_date, status), member:members!member_id(id, display_name, color)',
    )
    .eq('status', 'pending')
    .in('member_id', ids);
  if (error) throw error;
  return (data as PendingReview[]).filter((r) => r.weeks?.status === 'in_review');
}

export async function fetchReview(reviewId: string): Promise<PendingReview | null> {
  const { data, error } = await supabase
    .from('week_reviews')
    .select(
      '*, weeks(start_date, end_date, status), member:members!member_id(id, display_name, color)',
    )
    .eq('id', reviewId)
    .maybeSingle();
  if (error) throw error;
  return data as PendingReview | null;
}

export async function fetchMemberAssignments(
  weekId: string,
  memberId: string,
): Promise<AssignmentWithTask[]> {
  const { data, error } = await supabase
    .from('week_assignments')
    .select('*, tasks(name, icon, effort, kind)')
    .eq('week_id', weekId)
    .eq('member_id', memberId);
  if (error) throw error;
  return data as AssignmentWithTask[];
}

export async function confirmReview(
  reviewId: string,
  exceptions: { assignment_id: string; completed: number; half: number; comment?: string }[],
) {
  const { error } = await supabase.rpc('confirm_review', {
    p_review_id: reviewId,
    p_exceptions: exceptions,
  });
  if (error) throw error;
}

/** Revisar ahora a una persona en plena semana (validador). */
export async function reviewMemberNow(
  memberId: string,
  weekId: string,
  exceptions: { assignment_id: string; completed: number; half: number; comment?: string }[],
) {
  const { error } = await supabase.rpc('review_member_now', {
    p_member_id: memberId,
    p_week_id: weekId,
    p_exceptions: exceptions,
  });
  if (error) throw error;
}

export async function fetchMemberReview(weekId: string, memberId: string) {
  const { data, error } = await supabase
    .from('week_reviews')
    .select('id, status, reviewed_by')
    .eq('week_id', weekId)
    .eq('member_id', memberId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** A quiénes puedo revisar (soy su validador). */
export async function fetchValidatedIds(myMemberId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('member_validators')
    .select('member_id')
    .eq('validator_member_id', myMemberId);
  if (error) throw error;
  return (data ?? []).map((v) => v.member_id);
}
