import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/lib/i18n';
import Review from '@/app/(app)/review';
import { useActiveMember } from '@/features/household/hooks';
import { confirmReview } from '@/features/week/api';
import { useMemberAssignments, useReview } from '@/features/week/hooks';

const mockRouter = { back: jest.fn(), push: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ id: 'r1' }),
  Redirect: () => null,
}));
jest.mock('@/features/week/api', () => ({ confirmReview: jest.fn() }));
jest.mock('@/features/week/hooks', () => ({
  useReview: jest.fn(),
  useMemberAssignments: jest.fn(),
}));
jest.mock('@/features/household/hooks', () => ({ useActiveMember: jest.fn() }));

const mockConfirm = jest.mocked(confirmReview);
const mockReview = jest.mocked(useReview);
const mockLines = jest.mocked(useMemberAssignments);
const mockActive = jest.mocked(useActiveMember);

function line(id: string, name: string, quota: number, extra: Record<string, unknown> = {}) {
  return {
    id,
    quota,
    completed_times: quota,
    half_done_times: 0,
    priority_snapshot: false,
    review_comment: null,
    tasks: { name, icon: null, effort: 'medium', kind: 'assigned' },
    ...extra,
  };
}

function setup() {
  mockActive.mockReturnValue({ me: { id: 'me' }, isChildMode: false, isLoading: false } as never);
  mockReview.mockReturnValue({
    isPending: false,
    data: {
      id: 'r1',
      week_id: 'w1',
      member_id: 'kid',
      status: 'pending',
      member: { id: 'kid', display_name: 'Mica', color: null },
    },
  } as never);
  mockLines.mockReturnValue({
    isPending: false,
    isSuccess: true,
    data: [
      line('a1', 'Lavar los platos', 7),
      line('a2', 'Limpiar el baño', 1, { priority_snapshot: true }),
    ],
  } as never);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <Review />
    </QueryClientProvider>,
  );
}

describe('Revisión semanal', () => {
  beforeEach(() => jest.clearAllMocks());

  it('muestra todo completo y "Todo OK" confirma sin cambios', async () => {
    mockConfirm.mockResolvedValue(undefined);
    await setup();
    expect(screen.getByText('Revisión de Mica')).toBeOnTheScreen();
    expect(screen.getByText('7/7')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Todo OK' }));
    await waitFor(() => expect(mockConfirm).toHaveBeenCalledWith('r1', []));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/home'));
  });

  it('bajar de 7 a 5 completas cambia el botón y manda solo esa excepción', async () => {
    mockConfirm.mockResolvedValue(undefined);
    await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Cambiar: Lavar los platos' }));
    await fireEvent.press(screen.getByRole('button', { name: '− Completas' }));
    await fireEvent.press(screen.getByRole('button', { name: '− Completas' }));

    expect(screen.getByText('5/7')).toBeOnTheScreen();
    expect(screen.getByText(/Incompletas: 2/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Todo OK' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar con cambios' }));
    await waitFor(() =>
      expect(mockConfirm).toHaveBeenCalledWith('r1', [
        { assignment_id: 'a1', completed: 5, half: 0 },
      ]),
    );
  });

  it('"Dejar como estaba" vuelve a Todo OK', async () => {
    await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Cambiar: Lavar los platos' }));
    await fireEvent.press(screen.getByRole('button', { name: '− Completas' }));
    expect(screen.getByRole('button', { name: 'Confirmar con cambios' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Dejar como estaba' }));
    expect(screen.getByRole('button', { name: 'Todo OK' })).toBeOnTheScreen();
    expect(screen.getByText('7/7')).toBeOnTheScreen();
  });

  it('muestra el mensaje de la base si no es el validador', async () => {
    mockConfirm.mockRejectedValue({ code: '42501', message: 'No autorizado' });
    await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Todo OK' }));

    expect(await screen.findByText('No autorizado')).toBeOnTheScreen();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});
