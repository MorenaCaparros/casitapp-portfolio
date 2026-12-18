import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/lib/i18n';
import Rewards from '@/app/(app)/rewards';
import { useActiveMember } from '@/features/household/hooks';
import { requestVoucher } from '@/features/rewards/api';
import { useRewards } from '@/features/rewards/hooks';
import { useSectionsStore } from '@/stores/sections';

const mockRouter = { push: jest.fn(), back: jest.fn() };

jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/features/rewards/api', () => ({ requestVoucher: jest.fn() }));
jest.mock('@/features/rewards/hooks', () => ({
  useRewards: jest.fn(),
  useRewardAvailability: jest.fn(() => ({ data: [] })),
}));
jest.mock('@/features/household/hooks', () => ({ useActiveMember: jest.fn() }));

const mockRequest = jest.mocked(requestVoucher);
const mockRewards = jest.mocked(useRewards);
const mockActive = jest.mocked(useActiveMember);

const reward = (id: string, name: string, cost: number, audience: string, extra = {}) => ({
  id,
  name,
  cost,
  audience,
  icon: null,
  is_shared: false,
  active: true,
  ...extra,
});

const catalog = [
  reward('r1', 'Helado', 40, 'all'),
  reward('r2', 'Cena afuera', 30, 'adults'),
  reward('r3', 'Quedarse despierto', 60, 'minors'),
  reward('r4', 'Ocio en familia', 120, 'all', { is_shared: true }),
];

function setup(
  active: { id: string; role: string; display_name: string },
  balance: number,
  isChildMode = false,
) {
  mockActive.mockReturnValue({
    household: { id: 'h1' },
    members: [{ id: active.id, member_balances: { balance } }],
    active,
    isChildMode,
    isLoading: false,
  } as never);
  mockRewards.mockReturnValue({ isPending: false, data: catalog } as never);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <Rewards />
    </QueryClientProvider>,
  );
}

const open = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

describe('Recompensas', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSectionsStore.setState({ open: {} });
  });

  it('un niño ve las de todos y las de niños, no las de adultos', async () => {
    await setup({ id: 'kid', role: 'child', display_name: 'Mica' }, 100, true);
    expect(screen.getByText('Helado')).toBeOnTheScreen();
    expect(screen.getByText('Quedarse despierto')).toBeOnTheScreen();
    expect(screen.queryByText('Cena afuera')).toBeNull();
  });

  it('un adulto no ve las de niños', async () => {
    await setup({ id: 'dad', role: 'adult', display_name: 'Papá' }, 100);
    expect(screen.getByText('Cena afuera')).toBeOnTheScreen();
    expect(screen.queryByText('Quedarse despierto')).toBeNull();
  });

  it('si no alcanzan los puntos avisa cuántos faltan y no deja pedir', async () => {
    await setup({ id: 'kid', role: 'child', display_name: 'Mica' }, 100, true);
    await open('Ocio en familia');
    expect(screen.getByText('Te faltan 20 puntos')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Pedir: Ocio en familia' })).toBeDisabled();
    await open('Helado');
    expect(screen.getByRole('button', { name: 'Pedir: Helado' })).toBeEnabled();
  });

  it('pide la recompensa para el perfil activo y avisa que la aprueba un adulto', async () => {
    mockRequest.mockResolvedValue('v1');
    await setup({ id: 'kid', role: 'child', display_name: 'Mica' }, 100, true);
    await open('Helado');
    await fireEvent.press(screen.getByRole('button', { name: 'Pedir: Helado' }));

    await waitFor(() => expect(mockRequest).toHaveBeenCalledWith('r1', 'kid', expect.any(String)));
    expect(await screen.findByText(/Lo aprueba un adulto/)).toBeOnTheScreen();
  });

  it('las compartidas llevan la etiqueta y se piden como cualquier otra', async () => {
    await setup({ id: 'dad', role: 'adult', display_name: 'Papá' }, 200);
    await open('Ocio en familia');
    expect(screen.getByText(/Para hacer en familia/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Pedir: Ocio en familia' })).toBeEnabled();
  });

  it('solo el administrador ve agregar y editar', async () => {
    await setup({ id: 'dad', role: 'adult', display_name: 'Papá' }, 100);
    expect(screen.queryByRole('button', { name: 'Agregar una recompensa' })).toBeNull();
  });

  it('el catálogo es solo para pedir: ni el administrador ve agregar o editar (eso está en Hogar)', async () => {
    await setup({ id: 'mom', role: 'admin', display_name: 'Mamá' }, 100);
    expect(screen.getByText('Helado')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Agregar una recompensa' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Editar/ })).toBeNull();
  });
});
