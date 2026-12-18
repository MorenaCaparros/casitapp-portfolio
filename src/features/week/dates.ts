/** Fecha local como AAAA-MM-DD (sin pasar por UTC, que puede correr el día). */
export function toDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Primer día de la semana en curso. `weekStartDow`: 1 = lunes … 7 = domingo. */
export function currentWeekStart(today: Date, weekStartDow: number): string {
  const isoDow = today.getDay() === 0 ? 7 : today.getDay();
  const back = (isoDow - weekStartDow + 7) % 7;
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
  return toDateString(start);
}

/** "2026-11-16" → fecha local (evita que `new Date('2026-11-16')` caiga el día anterior). */
export function parseDateString(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}
