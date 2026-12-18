import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/lib/i18n';
import type { Household } from '@/features/household/api';
import { generateWeek, setSelfDone, takeFreeTask } from '@/features/week/api';
import { useCurrentWeek, useFreeTasks, useWeekAssignments } from '@/features/week/hooks';
import { WeekSection } from '@/features/week/WeekSection';

import { useSectionsStore } from '@/stores/sections';

jest.mock('@/features/availability/AvailabilityPicker', () => ({ AvailabilityPicker: () => null }));
jest.mock('@/features/swaps/SwapsSection', () => ({ SwapsSection: () => null }));
jest.mock('@/features/week/api', () => ({
  generateWeek: jest.fn(),
  setSelfDone: jest.fn(),
  takeFreeTask: jest.fn(),
}));
jest.mock('@/features/week/hooks', () => ({
  useCurrentWeek: jest.fn(),
  useWeekAssignments: jest.fn(),
  useFreeTasks: jest.fn(),
}));

const mockGenerate = jest.mocked(generateWeek);
const mockSelfDone = jest.mocked(setSelfDone);
const mockTake = jest.mocked(takeFreeTask);
const mockWeek = jest.mocked(useCurrentWeek);
const mockAssignments = jest.mocked(useWeekAssignments);
const mockFree = jest.mocked(useFreeTasks);

const household = { id: 'h1', week_start_dow: 1 } as Household;

function assignment(overrides: Record<string, unknown>) {
  return {
    id: 'a',
    week_id: 'w1',
    task_id: 't',
    member_id: 'me',
    source: 'assigned',
    quota: 7,
    points_snapshot: 5,
    priority_snapshot: false,
    self_done_count: 0,
    completed_times: 7,
    half_done_times: 0,
    review_comment: null,
    tasks: { name: 'Lavar los platos', icon: '🍽️', effort: 'medium', kind: 'shared' },
    ...overrides,
  };
}

function setup(props: {
  canGenerate: boolean;
  week: unknown;
  assignments?: unknown[];
  free?: unknown[];
}) {
  mockWeek.mockReturnValue({ isPending: false, data: props.week } as never);
  mockAssignments.mockReturnValue({ data: props.assignments ?? [] } as never);
  mockFree.mockReturnValue({ data: props.free ?? [] } as never);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <WeekSection
        household={household}
        memberId="me"
        memberName="Mamá"
        canGenerate={props.canGenerate}
      />
    </QueryClientProvider>,
  );
}

const openWeek = { id: 'w1', start_date: '2026-11-16', end_date: '2026-11-22', status: 'open' };

describe('Sección de la semana', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSectionsStore.setState({ open: {} });
  });

  it('el administrador puede armar la semana si todavía no existe', async () => {
    mockGenerate.mockResolvedValue('w1');
    await setup({ canGenerate: true, week: null });
    await fireEvent.press(screen.getByRole('button', { name: 'Armar la semana' }));

    await waitFor(() =>
      expect(mockGenerate).toHaveBeenCalledWith('h1', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)),
    );
  });

  it('los demás solo ven que falta armarla', async () => {
    await setup({ canGenerate: false, week: null });
    expect(screen.getByText('El administrador todavía no armó la semana.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Armar la semana' })).toBeNull();
  });

  it('muestra solo mis tareas, con las prioritarias marcadas y primero', async () => {
    await setup({
      canGenerate: false,
      week: openWeek,
      assignments: [
        assignment({
          id: 'a1',
          tasks: { name: 'Barrer', icon: null, effort: 'high', kind: 'assigned' },
        }),
        assignment({
          id: 'a2',
          quota: 1,
          priority_snapshot: true,
          tasks: { name: 'Limpiar el baño', icon: null, effort: 'very_high', kind: 'assigned' },
        }),
        assignment({
          id: 'a3',
          member_id: 'otra',
          tasks: { name: 'Cocinar', icon: null, effort: 'high', kind: 'shared' },
        }),
      ],
    });

    expect(screen.getByText('Prioritaria')).toBeOnTheScreen();
    expect(screen.queryByText(/Cocinar/)).toBeNull();
    const labels = screen
      .getAllByRole('button', { name: /^Marcar una hecha/ })
      .map((b) => b.props.accessibilityLabel);
    expect(labels).toEqual(['Marcar una hecha: Limpiar el baño', 'Marcar una hecha: Barrer']);
  });

  it('marcar una hecha guarda el recordatorio', async () => {
    mockSelfDone.mockResolvedValue(undefined);
    await setup({
      canGenerate: false,
      week: openWeek,
      assignments: [assignment({ id: 'a1', self_done_count: 2 })],
    });
    await fireEvent.press(screen.getByRole('button', { name: /^Marcar una hecha/ }));

    await waitFor(() => expect(mockSelfDone).toHaveBeenCalledWith('a1', 3));
  });

  it('en revisión ya no se puede marcar', async () => {
    await setup({
      canGenerate: false,
      week: { ...openWeek, status: 'in_review' },
      assignments: [assignment({ id: 'a1' })],
    });
    expect(screen.getByText(/La semana está en revisión/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Marcar una hecha/ })).toBeNull();
  });

  it('toma una tarea libre para el perfil que usa el celular', async () => {
    mockTake.mockResolvedValue('x');
    await setup({
      canGenerate: false,
      week: openWeek,
      free: [{ id: 'f1', name: 'Lavar el auto', icon: '🚗', points_per_time: 15 }],
    });
    await fireEvent.press(screen.getByRole('button', { name: /^Tareas libres/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Tomar: Lavar el auto' }));

    await waitFor(() =>
      expect(mockTake).toHaveBeenCalledWith({
        taskId: 'f1',
        memberId: 'me',
        clientId: expect.any(String),
      }),
    );
  });

  const inCategory = (id: string, name: string, category: string, extra = {}) =>
    assignment({
      id,
      ...extra,
      tasks: { name, icon: null, effort: 'high', kind: 'assigned', category },
    });

  it('agrupa por categoría: abre la primera con pendientes y las demás se abren al tocarlas', async () => {
    await setup({
      canGenerate: false,
      week: openWeek,
      assignments: [inCategory('a1', 'Cocinar', 'kitchen'), inCategory('a2', 'Barrer', 'cleaning')],
    });
    expect(screen.getByText('Cocinar')).toBeOnTheScreen();
    expect(screen.queryByText('Barrer')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Limpieza, falta 1' }));
    expect(screen.getByText('Barrer')).toBeOnTheScreen();
  });

  it('buscando, se ven las coincidencias aunque su sección estuviera cerrada', async () => {
    await setup({
      canGenerate: false,
      week: openWeek,
      assignments: [inCategory('a1', 'Cocinar', 'kitchen'), inCategory('a2', 'Barrer', 'cleaning')],
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Buscar' }));
    await fireEvent.changeText(screen.getByLabelText('Buscar'), 'barr');
    expect(screen.getByText('Barrer')).toBeOnTheScreen();
    expect(screen.queryByText('Cocinar')).toBeNull();
  });
});
