import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/lib/i18n';
import Settings from '@/app/(app)/settings';
import { useActiveMember } from '@/features/household/hooks';
import { deleteMyAccount, setMyAnalytics } from '@/features/settings/api';
import { useAppearanceStore } from '@/stores/appearance';

jest.mock('expo-router', () => ({ Redirect: () => null }));
jest.mock('expo-constants', () => ({ expoConfig: { version: '1.2.3' } }));
jest.mock('@/lib/actions', () => ({ actionQueue: { clearAll: jest.fn() } }));
jest.mock('@/features/auth/api', () => ({ signOut: jest.fn() }));
jest.mock('@/features/notifications/push', () => ({
  enablePush: jest.fn().mockResolvedValue('unavailable'),
  disablePush: jest.fn(),
  isPushEnabled: () => false,
}));
jest.mock('@/features/settings/api', () => ({
  setMyAnalytics: jest.fn(),
  deleteMyAccount: jest.fn(),
}));
jest.mock('@/features/household/hooks', () => ({ useActiveMember: jest.fn() }));
jest.mock('@/lib/supabase', () => ({
  supabase: { auth: { signOut: jest.fn().mockResolvedValue({}) } },
}));

const mockAnalytics = jest.mocked(setMyAnalytics);
const mockDelete = jest.mocked(deleteMyAccount);
const mockActive = jest.mocked(useActiveMember);

function setup(role: string, childMode = false) {
  mockActive.mockReturnValue({
    me: { id: 'me', role, analytics_enabled: false },
    isChildMode: childMode,
    isLoading: false,
  } as never);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <Settings />
    </QueryClientProvider>,
  );
}

describe('Ajustes', () => {
  beforeEach(() => jest.clearAllMocks());

  it('se puede elegir la gama de color y el modo, y queda guardado', async () => {
    await setup('adult');
    await fireEvent.press(screen.getByRole('radio', { name: 'Océano' }));
    expect(useAppearanceStore.getState().accent).toBe('oceano');
    await fireEvent.press(screen.getByRole('radio', { name: 'Oscuro' }));
    expect(useAppearanceStore.getState().mode).toBe('dark');
    await fireEvent.press(screen.getByRole('radio', { name: 'Violeta' }));
    expect(useAppearanceStore.getState().accent).toBe('violeta');
    useAppearanceStore.setState({ mode: 'auto' });
  });

  it('un adulto puede activar la analítica', async () => {
    mockAnalytics.mockResolvedValue(undefined);
    await setup('adult');
    await fireEvent(screen.getByLabelText('Compartir datos anónimos de uso'), 'valueChange', true);
    await waitFor(() => expect(mockAnalytics).toHaveBeenCalledWith(true));
  });

  it('si los avisos todavía no están disponibles, lo explica', async () => {
    await setup('adult');
    await fireEvent(screen.getByLabelText('Recibir avisos en este celular'), 'valueChange', true);
    expect(await screen.findByText(/todavía no están disponibles/)).toBeOnTheScreen();
  });

  it('un adolescente no ve la opción de analítica', async () => {
    await setup('teen');
    expect(screen.queryByLabelText('Compartir datos anónimos de uso')).toBeNull();
    expect(screen.getByRole('button', { name: 'Borrar mi cuenta' })).toBeOnTheScreen();
  });

  it('desde el perfil de un niño no se entra a Ajustes', async () => {
    await setup('adult', true);
    expect(screen.queryByRole('button', { name: 'Borrar mi cuenta' })).toBeNull();
  });

  it('borrar la cuenta pide confirmación antes de hacer nada', async () => {
    await setup('adult');
    await fireEvent.press(screen.getByRole('button', { name: 'Borrar mi cuenta' }));
    expect(screen.getByText('¿Borrar tu cuenta?')).toBeOnTheScreen();
    expect(mockDelete).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByText('¿Borrar tu cuenta?')).toBeNull();
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('confirmada, borra la cuenta', async () => {
    mockDelete.mockResolvedValue(undefined);
    await setup('adult');
    await fireEvent.press(screen.getByRole('button', { name: 'Borrar mi cuenta' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Sí, borrar mi cuenta' }));
    await waitFor(() => expect(mockDelete).toHaveBeenCalledTimes(1));
  });

  it('si la base lo rechaza (único administrador), muestra el motivo y no cierra nada', async () => {
    mockDelete.mockRejectedValue({
      code: '23514',
      message: 'Nombrá a otro administrador antes de borrar tu cuenta',
    });
    await setup('admin');
    await fireEvent.press(screen.getByRole('button', { name: 'Borrar mi cuenta' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Sí, borrar mi cuenta' }));
    expect(
      await screen.findByText('Nombrá a otro administrador antes de borrar tu cuenta'),
    ).toBeOnTheScreen();
  });
});
