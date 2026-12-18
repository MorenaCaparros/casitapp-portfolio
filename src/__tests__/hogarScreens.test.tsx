import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/lib/i18n';
import People from '@/app/(app)/people';
import RewardsAdmin from '@/app/(app)/rewards-admin';
import Rules from '@/app/(app)/rules';
import { loadDefaultCatalog, updateMemberRole } from '@/features/household/api';
import { useActiveMember } from '@/features/household/hooks';
import { useRewards } from '@/features/rewards/hooks';
import { weekProgress } from '@/features/week/progress';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, Redirect: () => null }));
jest.mock('@/features/household/api', () => ({
  updateMemberRole: jest.fn(),
  loadDefaultCatalog: jest.fn(),
  fetchUnlockMode: jest.fn(),
  updateUnlockMode: jest.fn(),
}));
jest.mock('@/features/household/hooks', () => ({ useActiveMember: jest.fn() }));
jest.mock('@/features/rewards/hooks', () => ({ useRewards: jest.fn() }));
jest.mock('@/features/rewards/api', () => ({ deleteReward: jest.fn() }));

const mockRole = jest.mocked(updateMemberRole);
const mockLoad = jest.mocked(loadDefaultCatalog);
const mockActive = jest.mocked(useActiveMember);
const mockRewards = jest.mocked(useRewards);

const wrap = (ui: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

const person = (id: string, name: string, role: string, userId: string | null) => ({
  id,
  display_name: name,
  role,
  user_id: userId,
  color: null,
});

describe('Personas y administradores', () => {
  const ana = person('ana', 'Ana', 'admin', 'u1');
  const bruno = person('bruno', 'Bruno', 'adult', 'u2');
  const teo = person('teo', 'Teo', 'teen', null);
  const mica = person('mica', 'Mica', 'child', null);

  function setup(members: unknown[], active = ana) {
    mockActive.mockReturnValue({
      me: ana,
      members,
      active,
      isChildMode: false,
      isLoading: false,
    } as never);
    return wrap(<People />);
  }

  beforeEach(() => {
    jest.clearAllMocks();
    mockRole.mockResolvedValue(undefined);
  });

  it('el administrador puede nombrar administrador a su pareja', async () => {
    await setup([ana, bruno]);
    await fireEvent(screen.getByLabelText('Es administrador: Bruno'), 'valueChange', true);
    await waitFor(() => expect(mockRole).toHaveBeenCalledWith('bruno', 'admin'));
  });

  it('y quitarle el rol si hay otro administrador', async () => {
    await setup([ana, { ...bruno, role: 'admin' }]);
    await fireEvent(screen.getByLabelText('Es administrador: Bruno'), 'valueChange', false);
    await waitFor(() => expect(mockRole).toHaveBeenCalledWith('bruno', 'adult'));
  });

  it('el único administrador no puede dejar de serlo', async () => {
    await setup([ana, bruno]);
    expect(screen.getByText(/único administrador/)).toBeOnTheScreen();
    await fireEvent(screen.getByLabelText('Es administrador: Ana'), 'valueChange', false);
    expect(mockRole).not.toHaveBeenCalled();
  });

  it('los adolescentes y niños sin cuenta no tienen ese interruptor', async () => {
    await setup([ana, teo, mica]);
    expect(screen.queryByLabelText('Es administrador: Teo')).toBeNull();
    expect(screen.queryByLabelText('Es administrador: Mica')).toBeNull();
  });

  it('muestra el motivo si la base lo rechaza', async () => {
    mockRole.mockRejectedValue({
      code: '23514',
      message: 'El hogar tiene que conservar al menos un administrador',
    });
    await setup([ana, { ...bruno, role: 'admin' }]);
    await fireEvent(screen.getByLabelText('Es administrador: Bruno'), 'valueChange', false);
    expect(await screen.findByText(/conservar al menos un administrador/)).toBeOnTheScreen();
  });
});

describe('Recompensas del hogar (configuración)', () => {
  const reward = (id: string, name: string, active = true) => ({
    id,
    name,
    active,
    cost: 50,
    audience: 'all',
    icon: null,
    is_shared: false,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockActive.mockReturnValue({
      household: { id: 'h1' },
      active: { role: 'admin' },
      isChildMode: false,
      isLoading: false,
    } as never);
  });

  it('el administrador ve todas, también las desactivadas, y puede agregar y editar', async () => {
    mockRewards.mockReturnValue({
      isPending: false,
      data: [reward('r1', 'Helado'), reward('r2', 'Cine', false)],
    } as never);
    await wrap(<RewardsAdmin />);
    expect(screen.getByText('Helado')).toBeOnTheScreen();
    expect(screen.getByText('Cine')).toBeOnTheScreen();
    expect(screen.getByText(/No disponible/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Agregar una recompensa' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/reward-edit');
    await fireEvent.press(screen.getByRole('button', { name: 'Helado' }));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/reward-edit',
      params: { id: 'r1' },
    });
  });

  it('si no hay ninguna ofrece cargar las sugeridas', async () => {
    mockRewards.mockReturnValue({ isPending: false, data: [] } as never);
    mockLoad.mockResolvedValue(10);
    await wrap(<RewardsAdmin />);
    await fireEvent.press(screen.getByRole('button', { name: 'Cargar las sugeridas' }));
    await waitFor(() => expect(mockLoad).toHaveBeenCalledWith('h1'));
  });
});

describe('progreso de la semana', () => {
  it('suma lo marcado sobre lo que le toca a esa persona', () => {
    const lines = [
      { member_id: 'a', quota: 7, self_done_count: 3 },
      { member_id: 'a', quota: 2, self_done_count: 5 }, // no cuenta de más que la cuota
      { member_id: 'b', quota: 4, self_done_count: 4 },
      { member_id: 'a', quota: 0, self_done_count: 0 },
    ];
    expect(weekProgress(lines, 'a')).toEqual({ total: 9, done: 5, ratio: 5 / 9 });
    expect(weekProgress(lines, 'b').ratio).toBe(1);
  });

  it('sin tareas no divide por cero', () => {
    expect(weekProgress([], 'a')).toEqual({ total: 0, done: 0, ratio: 0 });
  });
});

describe('eliminar deslizando', () => {
  it('la acción Eliminar de una recompensa borra esa recompensa', async () => {
    const { deleteReward } = jest.requireMock('@/features/rewards/api') as {
      deleteReward: jest.Mock;
    };
    mockActive.mockReturnValue({
      household: { id: 'h1' },
      active: { role: 'admin' },
      isChildMode: false,
      isLoading: false,
    } as never);
    mockRewards.mockReturnValue({
      isPending: false,
      data: [
        {
          id: 'r1',
          name: 'Helado',
          active: true,
          cost: 50,
          audience: 'all',
          icon: null,
          is_shared: false,
        },
      ],
    } as never);
    deleteReward.mockResolvedValue(undefined);
    await wrap(<RewardsAdmin />);
    await fireEvent.press(screen.getByRole('button', { name: 'Eliminar: Helado' }));
    await waitFor(() => expect(deleteReward).toHaveBeenCalledWith('r1'));
  });
});

describe('tareas diarias y opcionales', () => {
  it('la diaria lleva cuenta a hoy como el servidor (piso de cuota × día / 7)', () => {
    const { dailyTarget, weekDayNumber } = jest.requireActual('@/features/week/progress');
    expect(weekDayNumber('2026-11-16', '2026-11-18')).toBe(3);
    expect(weekDayNumber('2026-11-16', '2026-12-30')).toBe(7);
    expect(weekDayNumber('2026-11-16', '2026-11-10')).toBe(1);
    expect(dailyTarget(7, 3)).toBe(3);
    expect(dailyTarget(14, 3)).toBe(6);
    expect(dailyTarget(3, 2)).toBe(0);
  });

  it('el progreso de la semana no exige las opcionales', () => {
    const lines = [
      { member_id: 'a', quota: 4, self_done_count: 4, optional_snapshot: false },
      { member_id: 'a', quota: 1, self_done_count: 0, optional_snapshot: true },
    ];
    expect(weekProgress(lines, 'a')).toEqual({ total: 4, done: 4, ratio: 1 });
  });
});

describe('Reglas del hogar', () => {
  it('el administrador cambia cómo se desbloquean las recompensas', async () => {
    const api = jest.requireMock('@/features/household/api') as {
      fetchUnlockMode: jest.Mock;
      updateUnlockMode: jest.Mock;
    };
    api.fetchUnlockMode.mockResolvedValue('marked');
    api.updateUnlockMode.mockResolvedValue(undefined);
    mockActive.mockReturnValue({
      household: { id: 'h1' },
      active: { role: 'admin' },
      isChildMode: false,
      isLoading: false,
    } as never);
    await wrap(<Rules />);
    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Solo lo que ya revisó la otra persona' }),
    );
    await waitFor(() => expect(api.updateUnlockMode).toHaveBeenCalledWith('h1', 'reviewed'));
  });
});
