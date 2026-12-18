import { groupPending, openByDefault } from '@/features/week/progress';
import { currentWeekStart, parseDateString, toDateString } from '@/features/week/dates';
import {
  buildExceptions,
  changeCompleted,
  changeHalf,
  clampCounts,
  incompleteOf,
  sortLines,
  type ReviewLine,
} from '@/features/week/review';
import { normalizeTaskInput, validateTask, type TaskInput } from '@/features/tasks/model';

describe('semana', () => {
  it('formatea la fecha local sin correr el día', () => {
    expect(toDateString(new Date(2026, 10, 1))).toBe('2026-11-01');
    expect(toDateString(parseDateString('2026-11-16'))).toBe('2026-11-16');
  });

  it.each([
    [new Date(2026, 10, 16), 1, '2026-11-16'], // lunes
    [new Date(2026, 10, 18), 1, '2026-11-16'], // miércoles
    [new Date(2026, 10, 22), 1, '2026-11-16'], // domingo
    [new Date(2026, 10, 23), 1, '2026-11-23'], // lunes siguiente
    [new Date(2026, 10, 22), 7, '2026-11-22'], // semana que empieza el domingo
    [new Date(2026, 10, 25), 7, '2026-11-22'],
    [new Date(2026, 11, 2), 1, '2026-11-30'], // cruza de mes
  ])('%s con inicio en %s -> %s', (today, dow, expected) => {
    expect(currentWeekStart(today, dow)).toBe(expected);
  });
});

const line = (overrides: Partial<ReviewLine> = {}): ReviewLine => ({
  id: 'a1',
  name: 'Lavar los platos',
  icon: null,
  quota: 7,
  completed: 7,
  half: 0,
  priority: false,
  comment: null,
  ...overrides,
});

describe('revisión', () => {
  it('calcula las incompletas', () => {
    expect(incompleteOf(7, 5, 0)).toBe(2);
    expect(incompleteOf(7, 4, 1)).toBe(2);
    expect(incompleteOf(7, 7, 0)).toBe(0);
  });

  it('mantiene los contadores dentro de la cuota', () => {
    expect(clampCounts(7, 9, 0)).toEqual({ completed: 7, half: 0 });
    expect(clampCounts(7, -2, 0)).toEqual({ completed: 0, half: 0 });
    expect(clampCounts(7, 5, 5)).toEqual({ completed: 5, half: 2 });
  });

  it('bajar las completas de 7 a 5 deja 2 incompletas', () => {
    const l = line();
    let edit = { completed: l.completed, half: l.half };
    edit = changeCompleted(l, edit, -1);
    edit = changeCompleted(l, edit, -1);
    expect(edit).toEqual({ completed: 5, half: 0 });
    expect(incompleteOf(l.quota, edit.completed, edit.half)).toBe(2);
  });

  it('las a medio hacer no pueden superar lo que queda de la cuota', () => {
    const l = line({ quota: 2 });
    let edit = { completed: 2, half: 0 };
    edit = changeHalf(l, edit, 1);
    expect(edit).toEqual({ completed: 2, half: 0 });
    edit = changeCompleted(l, edit, -1);
    edit = changeHalf(l, edit, 1);
    expect(edit).toEqual({ completed: 1, half: 1 });
  });

  it('solo manda las líneas que cambiaron ("Todo OK" no manda nada)', () => {
    const lines = [line({ id: 'a1' }), line({ id: 'a2', quota: 1, completed: 1 })];
    expect(buildExceptions(lines, {})).toEqual([]);
    expect(buildExceptions(lines, { a1: { completed: 7, half: 0 } })).toEqual([]);
    expect(
      buildExceptions(lines, { a1: { completed: 5, half: 1 }, a2: { completed: 1, half: 0 } }),
    ).toEqual([{ assignment_id: 'a1', completed: 5, half: 1 }]);
  });

  it('un comentario solo también cuenta como cambio', () => {
    expect(
      buildExceptions([line()], { a1: { completed: 7, half: 0, comment: '  quedó brillante  ' } }),
    ).toEqual([{ assignment_id: 'a1', completed: 7, half: 0, comment: 'quedó brillante' }]);
    expect(buildExceptions([line()], { a1: { completed: 7, half: 0, comment: '   ' } })).toEqual(
      [],
    );
  });

  it('ordena las prioritarias primero', () => {
    const sorted = sortLines([
      { name: 'Barrer', priority: false },
      { name: 'Baño', priority: true },
      { name: 'Aspirar', priority: false },
    ]);
    expect(sorted.map((l) => l.name)).toEqual(['Baño', 'Aspirar', 'Barrer']);
  });
});

describe('tareas', () => {
  const base: TaskInput = {
    name: ' Barrer ',
    icon: ' 🧹 ',
    effort: 'high',
    points_per_time: 8,
    kind: 'assigned',
    weekly_quantity: 2,
    max_per_week: 3,
    is_priority: false,
    rotation_enabled: true,
    active: true,
    category: 'cleaning',
    cadence: 'weekly',
    is_optional: false,
  };

  it('las libres no llevan cantidad semanal ni rotación', () => {
    const out = normalizeTaskInput({ ...base, kind: 'free' });
    expect(out.weekly_quantity).toBeNull();
    expect(out.rotation_enabled).toBe(false);
  });

  it('el tope semanal solo queda en las libres', () => {
    expect(normalizeTaskInput({ ...base, kind: 'free' }).max_per_week).toBe(3);
    expect(normalizeTaskInput({ ...base, kind: 'assigned' }).max_per_week).toBeNull();
  });

  it('valida el tope de las libres (vacío = sin tope)', () => {
    expect(
      validateTask({ name: 'X', points: '5', quantity: '', kind: 'free', maxPerWeek: '' }),
    ).toEqual({});
    expect(
      validateTask({ name: 'X', points: '5', quantity: '', kind: 'free', maxPerWeek: '0' }),
    ).toEqual({ maxPerWeek: 'invalidNumber' });
    expect(
      validateTask({ name: 'X', points: '5', quantity: '1', kind: 'assigned', maxPerWeek: 'x' }),
    ).toEqual({});
  });

  it('solo las asignadas rotan', () => {
    expect(normalizeTaskInput({ ...base, kind: 'shared' }).rotation_enabled).toBe(false);
    expect(normalizeTaskInput(base).rotation_enabled).toBe(true);
  });

  it('limpia espacios', () => {
    const out = normalizeTaskInput(base);
    expect(out.name).toBe('Barrer');
    expect(out.icon).toBe('🧹');
  });

  it('valida nombre, puntos y cantidad', () => {
    expect(validateTask({ name: 'X', points: '8', quantity: '2', kind: 'assigned' })).toEqual({});
    expect(validateTask({ name: ' ', points: 'ocho', quantity: '0', kind: 'assigned' })).toEqual({
      name: 'required',
      points: 'invalidNumber',
      quantity: 'invalidNumber',
    });
    expect(validateTask({ name: 'X', points: '5', quantity: '', kind: 'free' })).toEqual({});
  });
});

describe('tareas diarias y opcionales (modelo)', () => {
  const base: TaskInput = {
    name: 'Cama',
    icon: null,
    effort: 'low',
    points_per_time: 2,
    kind: 'assigned',
    weekly_quantity: 7,
    max_per_week: null,
    is_priority: false,
    rotation_enabled: true,
    active: true,
    category: 'cleaning',
    cadence: 'daily',
    is_optional: false,
  };

  it('una diaria necesita al menos 7 por semana', () => {
    expect(
      validateTask({ name: 'Cama', points: '2', quantity: '3', kind: 'assigned', cadence: 'daily' })
        .quantity,
    ).toBe('dailyMin');
    expect(
      validateTask({ name: 'Cama', points: '2', quantity: '7', kind: 'assigned', cadence: 'daily' })
        .quantity,
    ).toBeUndefined();
    expect(
      validateTask({
        name: 'Cama',
        points: '2',
        quantity: '3',
        kind: 'assigned',
        cadence: 'weekly',
      }).quantity,
    ).toBeUndefined();
  });

  it('las libres no son diarias ni se marcan opcionales', () => {
    const out = normalizeTaskInput({
      ...base,
      kind: 'free',
      weekly_quantity: null,
      max_per_week: 2,
      is_optional: true,
    });
    expect([out.cadence, out.is_optional]).toEqual(['weekly', false]);
  });

  it('una opcional no puede ser prioritaria', () => {
    expect(
      normalizeTaskInput({ ...base, cadence: 'weekly', is_optional: true, is_priority: true })
        .is_priority,
    ).toBe(false);
  });
});

describe('secciones de tareas', () => {
  const line = (over: Record<string, unknown> = {}) => ({ quota: 7, self_done_count: 0, ...over });

  it('cuenta las obligatorias sin completar', () => {
    expect(
      groupPending([line(), line({ self_done_count: 7 }), line({ optional_snapshot: true })]),
    ).toBe(1);
  });

  it('abre las que tienen una diaria atrasada', () => {
    const daily = line({ cadence_snapshot: 'daily', self_done_count: 1 });
    expect(openByDefault([[line()], [daily]], 4)).toEqual([false, true]);
  });

  it('sin nada atrasado abre la primera con pendientes, y si hay una sola, esa', () => {
    expect(openByDefault([[line({ self_done_count: 7 })], [line()], [line()]], 1)).toEqual([
      false,
      true,
      false,
    ]);
    expect(openByDefault([[line({ self_done_count: 7 })]], 1)).toEqual([true]);
  });
});
