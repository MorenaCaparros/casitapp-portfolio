import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import '@/lib/i18n';
import { OfflineBanner } from '@/features/offline/OfflineBanner';
import { requestVoucher } from '@/features/rewards/api';
import { actionQueue } from '@/lib/actions';
import { createMemoryStorage, setAppStorage } from '@/lib/appStorage';
import { useSessionStore } from '@/stores/session';

jest.mock('@/features/week/api', () => ({
  confirmReview: jest.fn(),
  setSelfDone: jest.fn(),
  takeFreeTask: jest.fn(),
}));
jest.mock('@/features/rewards/api', () => ({ requestVoucher: jest.fn() }));
const mockRequest = jest.mocked(requestVoucher);

describe('Aviso de conexión', () => {
  beforeEach(() => {
    setAppStorage(createMemoryStorage());
    useSessionStore.setState({ session: { user: { id: 'u1' } } as never });
    onlineManager.setOnline(true);
  });

  it('no muestra nada si hay conexión y no hay nada pendiente', async () => {
    await render(<OfflineBanner />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/esperando para enviarse/)).toBeNull();
  });

  it('sin conexión avisa que se está viendo lo último que se cargó', async () => {
    await render(<OfflineBanner />);
    await act(async () => onlineManager.setOnline(false));
    expect(
      await screen.findByText('Sin conexión. Estás viendo lo último que se cargó.'),
    ).toBeOnTheScreen();
  });

  it('cuenta las acciones que esperan para enviarse', async () => {
    await render(<OfflineBanner />);
    await act(async () => {
      actionQueue.enqueue('take_free', { taskId: 't1' });
    });
    expect(await screen.findByText('1 acción esperando para enviarse.')).toBeOnTheScreen();
    await act(async () => {
      actionQueue.enqueue('request_voucher', { rewardId: 'r1' });
    });
    expect(await screen.findByText('2 acciones esperando para enviarse.')).toBeOnTheScreen();
  });

  it('muestra lo que el servidor no aceptó y se puede descartar', async () => {
    mockRequest.mockRejectedValue({ code: '23514', message: 'Saldo insuficiente' });
    actionQueue.enqueue('request_voucher', { rewardId: 'r1', memberId: 'm1' });
    await actionQueue.flush();

    await render(<OfflineBanner />);
    expect(screen.getByText('Pedir recompensa: Saldo insuficiente')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: /Entendido/ }));
    expect(screen.queryByText('Pedir recompensa: Saldo insuficiente')).toBeNull();
  });
});
