export type ProgressLine = {
  member_id: string;
  quota: number;
  self_done_count: number;
  /** Las opcionales no entran en "lo que me toca": suman si se hacen, pero no se exigen. */
  optional_snapshot?: boolean;
};

/** Cuántas veces dijo haber hecho una persona (lo que marcó) sobre lo que le toca (obligatorio) esta semana. */
export function weekProgress(assignments: ProgressLine[], memberId: string) {
  const mine = assignments.filter(
    (a) => a.member_id === memberId && a.quota > 0 && !a.optional_snapshot,
  );
  const total = mine.reduce((sum, a) => sum + a.quota, 0);
  const done = mine.reduce((sum, a) => sum + Math.min(a.self_done_count, a.quota), 0);
  return { total, done, ratio: total === 0 ? 0 : done / total };
}

/** Día de la semana en curso, de 1 a 7 (el primer día es 1). Con fechas AAAA-MM-DD. */
export function weekDayNumber(startDate: string, today: string): number {
  const ms = Date.parse(`${today}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`);
  return Math.min(7, Math.max(1, Math.floor(ms / 86_400_000) + 1));
}

/** Cuántas veces de una tarea diaria deberías llevar a hoy (misma cuenta que el servidor). */
export function dailyTarget(quota: number, dayNumber: number): number {
  return Math.floor((quota * dayNumber) / 7);
}

export type GroupLine = {
  quota: number;
  self_done_count: number;
  optional_snapshot?: boolean;
  cadence_snapshot?: string;
};

/** Cuántas tareas obligatorias de un grupo todavía no están completas. */
export function groupPending(lines: GroupLine[]): number {
  return lines.filter((l) => !l.optional_snapshot && l.self_done_count < l.quota).length;
}

/**
 * Qué secciones arrancan abiertas: las que tienen una diaria atrasada. Si no hay ninguna, la primera con
 * algo pendiente. Con una sola sección, abierta.
 */
export function openByDefault(groups: GroupLine[][], dayNumber: number): boolean[] {
  if (groups.length === 1) return [true];
  const due = groups.map((lines) =>
    lines.some(
      (l) =>
        !l.optional_snapshot &&
        l.cadence_snapshot === 'daily' &&
        l.self_done_count < dailyTarget(l.quota, dayNumber),
    ),
  );
  if (due.some(Boolean)) return due;
  const first = groups.findIndex((lines) => groupPending(lines) > 0);
  return groups.map((_, index) => index === first);
}
