import {
  compare,
  completionRate,
  pointsByWeek,
  topTasks,
  weekHistory,
  type AssignmentRow,
  type LedgerRow,
} from '@/features/metrics/metrics';

const weeks = [
  { id: 'w2', start_date: '2026-11-09' },
  { id: 'w1', start_date: '2026-11-02' },
];
const L = (member: string, week: string | null, kind: LedgerRow['kind'], n: number): LedgerRow => ({
  member_id: member,
  week_id: week,
  kind,
  applied_amount: n,
});
const ledger = [
  L('a', 'w1', 'task', 100),
  L('a', 'w1', 'penalty', -10),
  L('a', 'w2', 'task', 80),
  L('a', 'w2', 'streak_bonus', 8),
  L('a', null, 'redemption', -50),
  L('b', 'w1', 'task', 60),
];
const A = (member: string, task: string, quota: number, done: number): AssignmentRow => ({
  week_id: 'w1',
  member_id: member,
  task_id: task,
  quota,
  completed_times: done,
  half_done_times: 0,
  tasks: { name: task.toUpperCase(), icon: null },
});

describe('métricas', () => {
  it('puntos por semana: más vieja primero, con descuentos y bonus, sin canjes', () => {
    expect(pointsByWeek(weeks, ledger, 'a').map((p) => p.total)).toEqual([90, 88]);
  });

  it('cumplimiento: completas sobre lo comprometido, sin pasarse de la cuota', () => {
    expect(completionRate([A('a', 'x', 4, 3), A('a', 'y', 1, 5), A('b', 'x', 4, 4)], 'a')).toBe(
      4 / 5,
    );
    expect(completionRate([], 'a')).toBeNull();
  });

  it('tareas más hechas, de mayor a menor y sin las que no se hicieron', () => {
    const list = topTasks([A('a', 'x', 4, 3), A('a', 'y', 7, 6), A('a', 'z', 2, 0)], 'a');
    expect(list.map((r) => [r.name, r.times])).toEqual([
      ['Y', 6],
      ['X', 3],
    ]);
  });

  it('comparación entre personas ordenada por puntos', () => {
    const r = compare(
      [
        { id: 'a', display_name: 'Ana' },
        { id: 'b', display_name: 'Bruno' },
      ],
      ledger,
      [],
    );
    expect(r.map((x) => [x.name, x.points])).toEqual([
      ['Ana', 178],
      ['Bruno', 60],
    ]);
  });

  it('historial: más nueva primero, con tareas, descuento y bonus', () => {
    const h = weekHistory(weeks, ledger, 'a');
    expect(h.map((x) => [x.start, x.tasks, x.penalty, x.bonus, x.total])).toEqual([
      ['2026-11-09', 80, 0, 8, 88],
      ['2026-11-02', 100, -10, 0, 90],
    ]);
    expect(weekHistory(weeks, ledger, 'zzz')).toEqual([]);
  });
});
