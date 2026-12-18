import { supabase } from '@/lib/supabase';
import type { AssignmentRow, LedgerRow, WeekRow } from '@/features/metrics/metrics';

export const METRIC_WEEKS = 12;

/** Semanas cerradas recientes con sus movimientos de puntos y tareas (todo lo lee la RLS del hogar). */
export async function fetchMetrics(householdId: string) {
  const { data: weeks, error: wError } = await supabase
    .from('weeks')
    .select('id, start_date')
    .eq('household_id', householdId)
    .eq('status', 'closed')
    .order('start_date', { ascending: false })
    .limit(METRIC_WEEKS);
  if (wError) throw wError;
  const weekRows = (weeks ?? []) as WeekRow[];
  const ids = weekRows.map((w) => w.id);
  if (ids.length === 0) {
    return { weeks: weekRows, ledger: [] as LedgerRow[], assignments: [] as AssignmentRow[] };
  }

  const [ledger, assignments] = await Promise.all([
    supabase
      .from('point_ledger')
      .select('member_id, week_id, kind, applied_amount')
      .in('week_id', ids),
    supabase
      .from('week_assignments')
      .select(
        'week_id, member_id, task_id, quota, completed_times, half_done_times, tasks(name, icon)',
      )
      .in('week_id', ids),
  ]);
  if (ledger.error) throw ledger.error;
  if (assignments.error) throw assignments.error;
  return {
    weeks: weekRows,
    ledger: (ledger.data ?? []) as LedgerRow[],
    assignments: (assignments.data ?? []) as unknown as AssignmentRow[],
  };
}
