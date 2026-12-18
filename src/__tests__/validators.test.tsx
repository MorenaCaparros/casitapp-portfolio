import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/lib/i18n';
import Validators from '@/app/(app)/validators';
import { addValidator, fetchValidators, removeValidator } from '@/features/household/api';
import { useActiveMember } from '@/features/household/hooks';
import type { MemberRole } from '@/features/household/api';
import { isValidator, validatorCandidates } from '@/features/household/validators';

jest.mock('expo-router', () => ({ Redirect: () => null }));
jest.mock('@/features/household/api', () => ({
  fetchValidators: jest.fn(),
  addValidator: jest.fn(),
  removeValidator: jest.fn(),
}));
jest.mock('@/features/household/hooks', () => ({ useActiveMember: jest.fn() }));

const mockFetch = jest.mocked(fetchValidators);
const mockAdd = jest.mocked(addValidator);
const mockRemove = jest.mocked(removeValidator);
const mockActive = jest.mocked(useActiveMember);

const mama = { id: 'mama', display_name: 'Mamá', role: 'admin' as MemberRole, color: null };
const papa = { id: 'papa', display_name: 'Papá', role: 'adult' as MemberRole, color: null };
const mica = { id: 'mica', display_name: 'Mica', role: 'child' as MemberRole, color: null };

describe('candidatos a validador', () => {
  it('no incluye a la persona misma ni a los niños', () => {
    expect(validatorCandidates([mama, papa, mica], mica).map((m) => m.id)).toEqual([
      'mama',
      'papa',
    ]);
    expect(validatorCandidates([mama, papa, mica], mama).map((m) => m.id)).toEqual(['papa']);
  });

  it('reconoce si ya es validador', () => {
    const links = [{ member_id: 'mica', validator_member_id: 'mama' }];
    expect(isValidator(links, 'mica', 'mama')).toBe(true);
    expect(isValidator(links, 'mica', 'papa')).toBe(false);
  });
});

describe('Pantalla de validadores', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockActive.mockReturnValue({
      household: { id: 'h1' },
      members: [mama, papa, mica],
      active: mama,
      isChildMode: false,
      isLoading: false,
    } as never);
    mockFetch.mockResolvedValue([{ member_id: 'mica', validator_member_id: 'mama' }]);
    mockAdd.mockResolvedValue(undefined);
    mockRemove.mockResolvedValue(undefined);
  });

  async function setup() {
    await render(
      <QueryClientProvider client={new QueryClient()}>
        <Validators />
      </QueryClientProvider>,
    );
  }

  it('agrega un validador al activar el interruptor', async () => {
    await setup();
    await fireEvent(await screen.findByLabelText('Papá (Mica)'), 'valueChange', true);
    await waitFor(() => expect(mockAdd).toHaveBeenCalledWith('mica', 'papa'));
  });

  it('saca un validador al desactivarlo', async () => {
    await setup();
    await fireEvent(await screen.findByLabelText('Mamá (Mica)'), 'valueChange', false);
    await waitFor(() => expect(mockRemove).toHaveBeenCalledWith('mica', 'mama'));
  });

  it('avisa si alguien no tiene quien lo revise', async () => {
    await setup();
    await screen.findByLabelText('Papá (Mica)');
    expect(screen.getAllByText(/la semana se cerrará sola como Todo OK/).length).toBeGreaterThan(0);
  });
});
