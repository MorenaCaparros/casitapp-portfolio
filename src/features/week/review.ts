export type ReviewLine = {
  id: string;
  name: string;
  icon: string | null;
  quota: number;
  completed: number;
  half: number;
  priority: boolean;
  comment: string | null;
  /** Opcional: parte de lo que la persona marcó, no de "Todo OK". */
  optional?: boolean;
};

export type LineEdit = { completed: number; half: number; comment?: string };
export type ReviewException = {
  assignment_id: string;
  completed: number;
  half: number;
  comment?: string;
};

export function incompleteOf(quota: number, completed: number, half: number): number {
  return quota - completed - half;
}

/** Mantiene 0 ≤ completas, 0 ≤ a medio hacer y completas + a medio hacer ≤ cuota. */
export function clampCounts(quota: number, completed: number, half: number) {
  const c = Math.min(Math.max(completed, 0), quota);
  const h = Math.min(Math.max(half, 0), quota - c);
  return { completed: c, half: h };
}

/** Pasa de "contador de completas" a "contador de a medio hacer" sin romper la cuota. */
export function changeCompleted(line: ReviewLine, edit: LineEdit, delta: number): LineEdit {
  const next = clampCounts(line.quota, edit.completed + delta, edit.half);
  return { ...edit, ...next };
}

export function changeHalf(line: ReviewLine, edit: LineEdit, delta: number): LineEdit {
  const next = clampCounts(line.quota, edit.completed, edit.half + delta);
  return { ...edit, ...next };
}

/** Solo viajan al servidor las líneas que cambiaron respecto de "Todo OK". */
export function buildExceptions(
  lines: ReviewLine[],
  edits: Record<string, LineEdit>,
): ReviewException[] {
  const out: ReviewException[] = [];
  for (const line of lines) {
    const edit = edits[line.id];
    if (!edit) continue;
    const comment = edit.comment?.trim() || undefined;
    const changed = edit.completed !== line.completed || edit.half !== line.half || !!comment;
    if (changed) {
      out.push({
        assignment_id: line.id,
        completed: edit.completed,
        half: edit.half,
        ...(comment ? { comment } : {}),
      });
    }
  }
  return out;
}

/** Prioritarias primero, después por nombre. */
export function sortLines<T extends { priority: boolean; name: string }>(lines: T[]): T[] {
  return [...lines].sort(
    (a, b) => Number(b.priority) - Number(a.priority) || a.name.localeCompare(b.name, 'es'),
  );
}
