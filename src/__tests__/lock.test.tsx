import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';

import '@/lib/i18n';
import { authenticate, isDeviceLockAvailable } from '@/features/lock/biometric';
import { LOCK_AFTER_MS, LockGate } from '@/features/lock/LockGate';
import { appStorage } from '@/lib/appStorage';
import { useLockStore } from '@/stores/lock';

jest.mock('@/features/auth/api', () => ({ signOut: jest.fn() }));
jest.mock('@/features/lock/biometric', () => ({
  authenticate: jest.fn(),
  isDeviceLockAvailable: jest.fn(),
}));

const mockAuth = jest.mocked(authenticate);
const mockAvailable = jest.mocked(isDeviceLockAvailable);
const TITLE = 'CasitApp está bloqueada';

describe('Bloqueo con el desbloqueo del celular', () => {
  let change: (state: string) => void = () => {};

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      change = listener as (state: string) => void;
      return { remove: jest.fn() } as never;
    });
    mockAvailable.mockResolvedValue(true);
    mockAuth.mockResolvedValue(false);
    useLockStore.setState({ enabled: false, locked: false });
  });
  afterEach(() => jest.restoreAllMocks());

  it('activado, la app arranca bloqueada y recuerda la preferencia', () => {
    useLockStore.getState().setEnabled(true);
    expect(useLockStore.getState().locked).toBe(false);
    useLockStore.getState().restore();
    expect(useLockStore.getState()).toMatchObject({ enabled: true, locked: true });
    appStorage.removeItem('lock.v1');
  });

  it('desactivado nunca se bloquea', () => {
    useLockStore.getState().lock();
    expect(useLockStore.getState().locked).toBe(false);
  });

  it('bloqueada tapa la app hasta pasar el desbloqueo', async () => {
    useLockStore.setState({ enabled: true, locked: true });
    await render(<LockGate signedIn />);
    expect(screen.getByText(TITLE)).toBeOnTheScreen();
    await waitFor(() => expect(mockAuth).toHaveBeenCalledTimes(1));
    expect(useLockStore.getState().locked).toBe(true);

    mockAuth.mockResolvedValue(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Desbloquear' }));
    await waitFor(() => expect(screen.queryByText(TITLE)).toBeNull());
  });

  it('sin sesión se destraba: no pide nada después de entrar con la contraseña', async () => {
    useLockStore.setState({ enabled: true, locked: true });
    await render(<LockGate signedIn={false} />);
    await waitFor(() => expect(useLockStore.getState().locked).toBe(false));
    expect(mockAuth).not.toHaveBeenCalled();
  });

  it('si el celular ya no tiene ningún bloqueo, no deja a nadie afuera', async () => {
    mockAvailable.mockResolvedValue(false);
    useLockStore.setState({ enabled: true, locked: true });
    await render(<LockGate signedIn />);
    await waitFor(() => expect(useLockStore.getState().locked).toBe(false));
  });

  it('vuelve a bloquear solo si estuvo más de un minuto en segundo plano', async () => {
    useLockStore.setState({ enabled: true, locked: false });
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000);
    await render(<LockGate signedIn />);

    await act(() => change('background'));
    now.mockReturnValue(1_000 + LOCK_AFTER_MS - 1);
    await act(() => change('active'));
    expect(useLockStore.getState().locked).toBe(false);

    await act(() => change('background'));
    now.mockReturnValue(1_000 + 3 * LOCK_AFTER_MS);
    await act(() => change('active'));
    expect(useLockStore.getState().locked).toBe(true);
  });
});
