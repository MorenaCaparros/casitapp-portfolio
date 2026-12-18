import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { t } from 'i18next';

import '@/lib/i18n';
import { RewardsCatalog } from '@/features/rewards/RewardsCatalog';
import { useActiveMember } from '@/features/household/hooks';
import { useRewardAvailability, useRewards } from '@/features/rewards/hooks';
import { groupByPeriod, lockText, pendingVouchers } from '@/features/rewards/model';
import { useSectionsStore } from '@/stores/sections';

jest.mock('@/features/household/hooks', () => ({ useActiveMember: jest.fn() }));
jest.mock('@/features/rewards/hooks', () => ({
  useRewards: jest.fn(),
  useRewardAvailability: jest.fn(),
}));
const mockSubmit = jest.fn();
jest.mock('@/lib/actions', () => ({ submitAction: (...a: unknown[]) => mockSubmit(...a) }));

const reward = (id: string, name: string, period: string | null) => ({
  id,
  name,
  icon: null,
  cost: 10,
  audience: 'all',
  is_shared: false,
  active: true,
  category: null,
  limit_period: period,
  unlock_requires: 'none',
  unlock_scope: 'me',
});

function setup(lock: Record<string, unknown> | null) {
  jest.mocked(useActiveMember).mockReturnValue({
    household: { id: 'h' },
    members: [{ id: 'm', member_balances: { balance: 100 } }],
    active: { id: 'm', role: 'adult', display_name: 'Ana' },
    isLoading: false,
  } as never);
  jest.mocked(useRewards).mockReturnValue({
    isPending: false,
    data: [reward('r1', 'Play', 'day'), reward('r2', 'Cine', 'week'), reward('r3', 'Libre', null)],
  } as never);
  jest.mocked(useRewardAvailability).mockReturnValue({
    data: lock ? [{ reward_id: 'r2', missing: 0, who: null, ...lock }] : [],
  } as never);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <RewardsCatalog />
    </QueryClientProvider>,
  );
}

const open = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

describe('recompensas con desbloqueo', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSectionsStore.setState({ open: {} });
  });

  it('se agrupan por período y las diarias van primero', async () => {
    await setup(null);
    expect(screen.getByText('Diarias')).toBeOnTheScreen();
    expect(screen.getByText('Semanales')).toBeOnTheScreen();
    expect(screen.getByText('Sin límite')).toBeOnTheScreen();
    expect(screen.queryByText('Mensuales')).toBeNull();
  });

  it('una bloqueada muestra el candado con el motivo y no se puede pedir', async () => {
    await setup({ reason: 'others', who: 'Santi' });
    await open(/^Semanales/);
    await open('Cine');
    expect(screen.getByText(/Falta que estén al día: Santi/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Pedir: Cine' }));
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('las que no están bloqueadas se piden normalmente', async () => {
    await setup({ reason: 'others', who: 'Santi' });
    await open('Play');
    await fireEvent.press(screen.getByRole('button', { name: 'Pedir: Play' }));
    expect(mockSubmit).toHaveBeenCalledWith('request_voucher', { rewardId: 'r1', memberId: 'm' });
  });
});

describe('textos del candado', () => {
  it('dice cuántas tareas faltan', () => {
    expect(lockText(t, { reason: 'tasks_today', missing: 2, who: null })).toBe(
      'Te faltan 2 tareas de hoy',
    );
    expect(lockText(t, { reason: 'limit_month', missing: 0, who: null })).toBe(
      'Ya se usó este mes',
    );
    expect(lockText(t, { reason: null, missing: 0, who: null })).toBe('');
  });

  it('agrupa en el orden día, semana, mes y sin límite', () => {
    const items = [
      { limit_period: null },
      { limit_period: 'month' },
      { limit_period: 'day' },
      { limit_period: 'week' },
    ];
    expect(groupByPeriod(items).map((g) => g.period)).toEqual(['day', 'week', 'month', 'none']);
  });
});

describe('vales que piden atención', () => {
  const list = [
    { status: 'requested', requested_by: 'otra' },
    { status: 'approved', requested_by: 'yo' },
    { status: 'approved', requested_by: 'otra' },
    { status: 'used', requested_by: 'yo' },
  ];

  it('cuenta lo que hay para aprobar y mis vales sin usar', () => {
    expect(pendingVouchers(list, 'yo', true)).toBe(2);
    expect(pendingVouchers(list, 'yo', false)).toBe(1);
  });
});
