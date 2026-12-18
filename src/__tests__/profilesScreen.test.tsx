import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/lib/i18n';
import Profiles from '@/app/(app)/profiles';
import type { Member, MemberWithBalance } from '@/features/household/api';
import { verifyPin } from '@/features/household/api';
import { useActiveMember, useHasPin } from '@/features/household/hooks';
import { useProfileStore } from '@/stores/profile';

const mockRouter = { back: jest.fn(), push: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/features/household/api', () => ({ verifyPin: jest.fn() }));
jest.mock('@/features/household/hooks', () => ({
  useActiveMember: jest.fn(),
  useHasPin: jest.fn(),
}));

const mockVerify = jest.mocked(verifyPin);
const mockUseActive = jest.mocked(useActiveMember);
const mockUseHasPin = jest.mocked(useHasPin);

function member(overrides: Partial<MemberWithBalance>): MemberWithBalance {
  return {
    id: 'm',
    household_id: 'h',
    user_id: null,
    display_name: 'X',
    role: 'child',
    avatar: null,
    color: null,
    birth_year: null,
    analytics_enabled: false,
    created_at: '',
    removed_at: null,
    member_balances: null,
    ...overrides,
  };
}

const me = member({ id: 'me', user_id: 'u1', role: 'admin', display_name: 'Mamá' });
const dad = member({ id: 'dad', user_id: 'u2', role: 'adult', display_name: 'Papá' });
const kid = member({ id: 'kid', display_name: 'Mica' });

function setup(options: { hasPin: boolean; childMode: boolean }) {
  mockUseHasPin.mockReturnValue({ data: options.hasPin, isPending: false } as never);
  mockUseActive.mockReturnValue({
    me: me as Member,
    household: null,
    members: [me, dad, kid],
    active: options.childMode ? kid : me,
    isChildMode: options.childMode,
    isLoading: false,
  } as never);
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <Profiles />
    </QueryClientProvider>,
  );
}

describe('Cambio de perfil', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useProfileStore.setState({ activeMemberId: null });
  });

  it('muestra mi perfil y los de niños, pero no a otros adultos', async () => {
    await setup({ hasPin: true, childMode: false });
    expect(screen.getByRole('button', { name: 'Mamá' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Mica' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Papá' })).toBeNull();
  });

  it('con PIN creado pasa al perfil del niño', async () => {
    await setup({ hasPin: true, childMode: false });
    await fireEvent.press(screen.getByRole('button', { name: 'Mica' }));

    expect(useProfileStore.getState().activeMemberId).toBe('kid');
    expect(mockRouter.replace).toHaveBeenCalledWith('/home');
  });

  it('sin PIN no deja entrar al modo niño y ofrece crear el PIN', async () => {
    await setup({ hasPin: false, childMode: false });
    await fireEvent.press(screen.getByRole('button', { name: 'Mica' }));

    expect(useProfileStore.getState().activeMemberId).toBeNull();
    expect(await screen.findByText(/primero tenés que crear tu PIN/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Crear mi PIN' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/pin');
  });

  it('para volver de un perfil de niño pide el PIN y vuelve si es correcto', async () => {
    mockVerify.mockResolvedValue(true);
    useProfileStore.setState({ activeMemberId: 'kid' });
    await setup({ hasPin: true, childMode: true });
    await fireEvent.press(screen.getByRole('button', { name: 'Mamá' }));

    await fireEvent.changeText(await screen.findByLabelText('PIN'), '1234');
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar' }));

    await waitFor(() => expect(mockVerify).toHaveBeenCalledWith('me', '1234'));
    await waitFor(() => expect(useProfileStore.getState().activeMemberId).toBeNull());
    expect(mockRouter.replace).toHaveBeenCalledWith('/home');
  });

  it('con PIN incorrecto se queda en el perfil del niño y avisa', async () => {
    mockVerify.mockResolvedValue(false);
    useProfileStore.setState({ activeMemberId: 'kid' });
    await setup({ hasPin: true, childMode: true });
    await fireEvent.press(screen.getByRole('button', { name: 'Mamá' }));

    await fireEvent.changeText(await screen.findByLabelText('PIN'), '0000');
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar' }));

    expect(await screen.findByText(/PIN incorrecto/)).toBeOnTheScreen();
    expect(useProfileStore.getState().activeMemberId).toBe('kid');
  });
});
