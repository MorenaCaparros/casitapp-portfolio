import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';

import '@/lib/i18n';
import JoinHousehold from '@/app/(onboarding)/join';
import Invite from '@/app/(app)/invite';
import InviteLink from '@/app/invite/[code]';
import { acceptInvitation, createInvitation } from '@/features/household/api';
import { useActiveMember } from '@/features/household/hooks';
import { usePendingInvite } from '@/features/invite/pending';
import { createMemoryStorage, setAppStorage } from '@/lib/appStorage';

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn() };
let mockParams: { code?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  Redirect: () => null,
}));
jest.mock('@/features/household/api', () => ({
  createInvitation: jest.fn(),
  acceptInvitation: jest.fn(),
}));
jest.mock('@/features/household/hooks', () => ({ useActiveMember: jest.fn() }));

const mockCreate = jest.mocked(createInvitation);
const mockAccept = jest.mocked(acceptInvitation);
const mockActive = jest.mocked(useActiveMember);

const wrap = (ui: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

describe('invitar por QR y enlace', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setAppStorage(createMemoryStorage());
    usePendingInvite.setState({ code: null });
    mockParams = {};
    mockActive.mockReturnValue({
      household: { id: 'h1', name: 'Casa Pérez' },
      members: [],
      active: { role: 'admin' },
      isChildMode: false,
    } as never);
  });

  it('al crear la invitación muestra el QR, el código y el enlace', async () => {
    mockCreate.mockResolvedValue({
      code: 'K7M2X9PQ4A',
      expires_at: '2026-12-01T00:00:00Z',
    } as never);
    await wrap(<Invite />);
    await fireEvent.press(screen.getByRole('button', { name: 'Crear invitación' }));

    expect(await screen.findByTestId('qr-code')).toBeOnTheScreen();
    expect(screen.getByText('K7M2X9PQ4A')).toBeOnTheScreen();
    expect(screen.getByText('casitapp://invite/K7M2X9PQ4A')).toBeOnTheScreen();
  });

  it('el mensaje que se comparte lleva el enlace y también el código', async () => {
    mockCreate.mockResolvedValue({
      code: 'K7M2X9PQ4A',
      expires_at: '2026-12-01T00:00:00Z',
    } as never);
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await wrap(<Invite />);
    await fireEvent.press(screen.getByRole('button', { name: 'Crear invitación' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Compartir' }));

    const message = (share.mock.calls[0][0] as { message: string }).message;
    expect(message).toContain('casitapp://invite/K7M2X9PQ4A');
    expect(message).toContain('K7M2X9PQ4A');
    expect(message).toContain('Casa Pérez');
    share.mockRestore();
  });

  it('el enlace guarda el código y sigue por el camino normal', async () => {
    mockParams = { code: 'k7m2x9pq4a' };
    await render(<InviteLink />);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/'));
    expect(usePendingInvite.getState().code).toBe('K7M2X9PQ4A');
  });

  it('un enlace con un código inválido no guarda nada', async () => {
    mockParams = { code: 'hola' };
    await render(<InviteLink />);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/'));
    expect(usePendingInvite.getState().code).toBeNull();
  });

  it('la invitación pendiente sobrevive a cerrar la app (por si se registra antes de unirse)', () => {
    usePendingInvite.getState().set('K7M2X9PQ4A');
    usePendingInvite.setState({ code: null }); // "cerrar la app"
    usePendingInvite.getState().restore();
    expect(usePendingInvite.getState().code).toBe('K7M2X9PQ4A');
  });

  it('al unirse llega con el código cargado y solo pide el nombre', async () => {
    usePendingInvite.setState({ code: 'K7M2X9PQ4A' });
    mockAccept.mockResolvedValue('m1' as never);
    await wrap(<JoinHousehold />);
    expect(screen.getByText(/el código ya está cargado/)).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Tu nombre'), 'Santi');
    await fireEvent.press(screen.getByRole('button', { name: 'Unirme' }));

    await waitFor(() =>
      expect(mockAccept).toHaveBeenCalledWith({ code: 'K7M2X9PQ4A', displayName: 'Santi' }),
    );
    await waitFor(() => expect(usePendingInvite.getState().code).toBeNull());
  });

  it('sin enlace, la pantalla de unirse arranca vacía', async () => {
    await wrap(<JoinHousehold />);
    expect(screen.queryByText(/el código ya está cargado/)).toBeNull();
  });
});
