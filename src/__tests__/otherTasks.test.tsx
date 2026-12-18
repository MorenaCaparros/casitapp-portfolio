import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';

import '@/lib/i18n';
import { OtherTasks } from '@/features/week/OtherTasks';
import { useCurrentWeek, useValidatedIds, useWeekAssignments } from '@/features/week/hooks';

const mockRouter = { push: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/features/week/hooks', () => ({
  useCurrentWeek: jest.fn(),
  useWeekAssignments: jest.fn(),
  useValidatedIds: jest.fn(),
}));

const line = (id: string, member: string, name: string, quota: number, done: number) => ({
  id,
  member_id: member,
  quota,
  self_done_count: done,
  task_id: id,
  source: 'assigned',
  priority_snapshot: false,
  completed_times: 0,
  half_done_times: 0,
  tasks: { name, icon: null, effort: 'low', kind: 'assigned' },
});

function setup(status: string, validated: string[]) {
  jest
    .mocked(useCurrentWeek)
    .mockReturnValue({ isPending: false, data: { id: 'w1', status } } as never);
  jest.mocked(useWeekAssignments).mockReturnValue({
    data: [
      line('a', 'bruno', 'Platos', 7, 3),
      line('b', 'bruno', 'Basura', 2, 2),
      line('c', 'ana', 'Ropa', 1, 0),
    ],
  } as never);
  jest.mocked(useValidatedIds).mockReturnValue({ data: validated } as never);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <OtherTasks
        householdId="h"
        myMemberId="ana"
        member={{ id: 'bruno', display_name: 'Bruno' }}
      />
    </QueryClientProvider>,
  );
}

describe('Tareas de otra persona', () => {
  beforeEach(() => jest.clearAllMocks());

  it('muestra sus tareas y lo que dice haber hecho, y no las mías', async () => {
    await setup('open', ['bruno']);
    expect(screen.getByText('Dice que hizo 5 de 9')).toBeOnTheScreen();
    expect(screen.getByText('Platos')).toBeOnTheScreen();
    expect(screen.getByText('3/7')).toBeOnTheScreen();
    expect(screen.queryByText('Ropa')).toBeNull();
  });

  it('si soy su validador puedo revisar ahora y abre la revisión de esa semana y persona', async () => {
    await setup('open', ['bruno']);
    await fireEvent.press(screen.getByRole('button', { name: 'Revisar ahora: Bruno' }));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/review',
      params: { weekId: 'w1', memberId: 'bruno' },
    });
  });

  it('si no soy su validador no aparece el botón', async () => {
    await setup('open', []);
    expect(screen.queryByRole('button', { name: /Revisar ahora/ })).toBeNull();
  });

  it('con la semana en revisión tampoco (esa va por "Para revisar")', async () => {
    await setup('in_review', ['bruno']);
    expect(screen.queryByRole('button', { name: /Revisar ahora/ })).toBeNull();
  });
});
