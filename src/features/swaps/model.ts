export type SwapAssignment = {
  id: string;
  member_id: string;
  task_id: string;
  source: 'assigned' | 'shared_quota' | 'free_taken';
  quota: number;
};

/**
 * Tareas de otras personas con las que se puede intercambiar la `fromId`.
 * La base rechaza los cruces en los que alguien ya tiene la otra tarea esa semana (y las libres tomadas
 * no se intercambian), así que no se ofrecen.
 */
export function swapCandidates<T extends SwapAssignment>(assignments: T[], fromId: string): T[] {
  const from = assignments.find((a) => a.id === fromId);
  if (!from || from.source === 'free_taken') return [];
  const has = (memberId: string, taskId: string) =>
    assignments.some((a) => a.member_id === memberId && a.task_id === taskId);

  return assignments.filter(
    (a) =>
      a.member_id !== from.member_id &&
      a.source !== 'free_taken' &&
      a.quota > 0 &&
      !has(from.member_id, a.task_id) &&
      !has(a.member_id, from.task_id),
  );
}
