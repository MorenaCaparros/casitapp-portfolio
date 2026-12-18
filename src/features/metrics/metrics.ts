export type LedgerRow = {
  member_id: string;
  week_id: string | null;
  kind: 'task' | 'penalty' | 'streak_bonus' | 'redemption' | 'adjustment';
  applied_amount: number;
};
export type WeekRow = { id: string; start_date: string };
export type AssignmentRow = {
  week_id: string;
  member_id: string;
  task_id: string;
  quota: number;
  completed_times: number;
  half_done_times: number;
  tasks: { name: string; icon: string | null } | null;
};

/** Lo que cuenta para "puntos de la semana": no incluye lo que se gastó en recompensas. */
const EARNING: LedgerRow['kind'][] = ['task', 'penalty', 'streak_bonus', 'adjustment'];

/** Puntos ganados por semana (más vieja primero) para una persona. */
export function pointsByWeek(weeks: WeekRow[], ledger: LedgerRow[], memberId: string) {
  return [...weeks]
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
    .map((w) => ({
      weekId: w.id,
      start: w.start_date,
      total: ledger
        .filter((l) => l.week_id === w.id && l.member_id === memberId && EARNING.includes(l.kind))
        .reduce((sum, l) => sum + l.applied_amount, 0),
    }));
}

/** Qué parte de lo comprometido quedó completa (0 a 1). Sin compromisos devuelve null. */
export function completionRate(assignments: AssignmentRow[], memberId: string): number | null {
  const mine = assignments.filter((a) => a.member_id === memberId && a.quota > 0);
  const quota = mine.reduce((s, a) => s + a.quota, 0);
  if (quota === 0) return null;
  return mine.reduce((s, a) => s + Math.min(a.completed_times, a.quota), 0) / quota;
}

/** Tareas más hechas (veces completas) de una persona. */
export function topTasks(assignments: AssignmentRow[], memberId: string, limit = 5) {
  const byTask = new Map<string, { name: string; icon: string | null; times: number }>();
  for (const a of assignments) {
    if (a.member_id !== memberId || !a.tasks) continue;
    const row = byTask.get(a.task_id) ?? { name: a.tasks.name, icon: a.tasks.icon, times: 0 };
    row.times += a.completed_times;
    byTask.set(a.task_id, row);
  }
  return [...byTask.values()]
    .filter((r) => r.times > 0)
    .sort((a, b) => b.times - a.times || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/** Comparación entre personas: puntos ganados y cumplimiento en las semanas cargadas. */
export function compare(
  members: { id: string; display_name: string }[],
  ledger: LedgerRow[],
  assignments: AssignmentRow[],
) {
  return members
    .map((m) => ({
      id: m.id,
      name: m.display_name,
      points: ledger
        .filter((l) => l.member_id === m.id && EARNING.includes(l.kind))
        .reduce((s, l) => s + l.applied_amount, 0),
      rate: completionRate(assignments, m.id),
    }))
    .sort((a, b) => b.points - a.points);
}

/** Historial de semanas de una persona: tareas, descuentos y bonus (más nueva primero). */
export function weekHistory(weeks: WeekRow[], ledger: LedgerRow[], memberId: string) {
  return [...weeks]
    .sort((a, b) => b.start_date.localeCompare(a.start_date))
    .map((w) => {
      const rows = ledger.filter((l) => l.week_id === w.id && l.member_id === memberId);
      const sum = (kind: LedgerRow['kind']) =>
        rows.filter((l) => l.kind === kind).reduce((s, l) => s + l.applied_amount, 0);
      return {
        weekId: w.id,
        start: w.start_date,
        tasks: sum('task'),
        penalty: sum('penalty'),
        bonus: sum('streak_bonus'),
        total: sum('task') + sum('penalty') + sum('streak_bonus') + sum('adjustment'),
        hasData: rows.length > 0,
      };
    })
    .filter((h) => h.hasData);
}
