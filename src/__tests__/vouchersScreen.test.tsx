import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/lib/i18n';
import Vouchers from '@/app/(app)/vouchers';
import { useActiveMember } from '@/features/household/hooks';
import {
  approveVoucher,
  cancelVoucher,
  markVoucherUsed,
  rejectVoucher,
} from '@/features/rewards/api';
import { useVouchers } from '@/features/rewards/hooks';

jest.mock('@/features/rewards/api', () => ({
  approveVoucher: jest.fn(),
  rejectVoucher: jest.fn(),
  cancelVoucher: jest.fn(),
  markVoucherUsed: jest.fn(),
}));
jest.mock('@/features/rewards/hooks', () => ({ useVouchers: jest.fn() }));
jest.mock('@/features/household/hooks', () => ({ useActiveMember: jest.fn() }));

const mockApprove = jest.mocked(approveVoucher);
const mockReject = jest.mocked(rejectVoucher);
const mockCancel = jest.mocked(cancelVoucher);
const mockUse = jest.mocked(markVoucherUsed);
const mockVouchers = jest.mocked(useVouchers);
const mockActive = jest.mocked(useActiveMember);

const mom = { id: 'mom', role: 'admin', display_name: 'Mamá', color: null };
const dad = { id: 'dad', role: 'adult', display_name: 'Papá', color: null };
const kid = { id: 'kid', role: 'child', display_name: 'Mica', color: null };

const voucher = (id: string, by: typeof mom, status: string, name = 'Helado') => ({
  id,
  requested_by: by.id,
  status,
  cost_snapshot: 40,
  rewards: { name, icon: null },
  requester: by,
});

function setup(options: {
  me: typeof mom;
  active?: typeof mom;
  childMode?: boolean;
  members?: unknown[];
  list: unknown[];
}) {
  mockActive.mockReturnValue({
    me: options.me,
    household: { id: 'h1' },
    members: options.members ?? [mom, dad, kid],
    active: options.active ?? options.me,
    isChildMode: options.childMode ?? false,
    isLoading: false,
  } as never);
  mockVouchers.mockReturnValue({ isPending: false, data: options.list } as never);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <Vouchers />
    </QueryClientProvider>,
  );
}

describe('Vales', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    [mockApprove, mockReject, mockCancel, mockUse].forEach((m) => m.mockResolvedValue(undefined));
  });

  it('un adulto aprueba el pedido de un niño', async () => {
    await setup({ me: dad, list: [voucher('v1', kid, 'requested')] });
    await fireEvent.press(screen.getByRole('button', { name: 'Aprobar: Helado' }));
    await waitFor(() => expect(mockApprove).toHaveBeenCalledWith('v1'));
  });

  it('un adulto también puede rechazar', async () => {
    await setup({ me: dad, list: [voucher('v1', kid, 'requested')] });
    await fireEvent.press(screen.getByRole('button', { name: 'Rechazar: Helado' }));
    await waitFor(() => expect(mockReject).toHaveBeenCalledWith('v1'));
  });

  it('no deja aprobar el propio pedido si hay otro adulto', async () => {
    await setup({ me: dad, list: [voucher('v2', dad, 'requested', 'Cena')] });
    expect(screen.queryByRole('button', { name: 'Aprobar: Cena' })).toBeNull();
    expect(screen.getByText('Lo tiene que aprobar otro adulto.')).toBeOnTheScreen();
  });

  it('el único adulto sí puede aprobar el propio', async () => {
    await setup({ me: mom, members: [mom, kid], list: [voucher('v2', mom, 'requested', 'Cena')] });
    expect(screen.getByRole('button', { name: 'Aprobar: Cena' })).toBeOnTheScreen();
  });

  it('cancela un pedido propio', async () => {
    await setup({ me: dad, list: [voucher('v3', dad, 'requested', 'Cena')] });
    await fireEvent.press(screen.getByRole('button', { name: 'Cancelar pedido: Cena' }));
    await waitFor(() => expect(mockCancel).toHaveBeenCalledWith('v3'));
  });

  it('un adulto marca como usado el vale aprobado de su perfil', async () => {
    await setup({ me: dad, list: [voucher('v4', dad, 'approved', 'Cena')] });
    await fireEvent.press(screen.getByRole('button', { name: 'Marcar como usado: Cena' }));
    await waitFor(() => expect(mockUse).toHaveBeenCalledWith('v4'));
  });

  it('en modo niño no hay aprobaciones y el vale aprobado se muestra a un adulto', async () => {
    await setup({
      me: dad,
      active: kid,
      childMode: true,
      list: [voucher('v5', kid, 'approved'), voucher('v6', kid, 'requested', 'Plaza')],
    });
    expect(screen.queryByText('Para aprobar')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Aprobar/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Marcar como usado/ })).toBeNull();
    expect(screen.getByText('Mostráselo a un adulto para usarlo.')).toBeOnTheScreen();
  });
});
