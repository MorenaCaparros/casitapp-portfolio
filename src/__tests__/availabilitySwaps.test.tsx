import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/lib/i18n';
import { fetchModes, setAvailability } from '@/features/availability/api';
import { AvailabilityPicker } from '@/features/availability/AvailabilityPicker';
import { fetchPendingSwaps, respondSwap } from '@/features/swaps/api';
import { SwapsSection } from '@/features/swaps/SwapsSection';

import { useSectionsStore } from '@/stores/sections';

jest.mock('@/features/availability/api', () => ({
  fetchModes: jest.fn(),
  setAvailability: jest.fn(),
}));
jest.mock('@/features/swaps/api', () => ({ fetchPendingSwaps: jest.fn(), respondSwap: jest.fn() }));

const mockModes = jest.mocked(fetchModes);
const mockSet = jest.mocked(setAvailability);
const mockPending = jest.mocked(fetchPendingSwaps);
const mockRespond = jest.mocked(respondSwap);

const wrap = (ui: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

describe('Modo de la semana', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSet.mockResolvedValue(undefined);
    useSectionsStore.setState({ open: {} });
  });
  const open = () => fireEvent.press(screen.getByRole('button', { name: /^Mi semana/ }));

  it('cambia a ausente y avisa que las tareas se reparten', async () => {
    mockModes.mockResolvedValue([]);
    await wrap(<AvailabilityPicker weekId="w1" memberId="me" memberName="Mamá" isSelf />);
    await open();
    await fireEvent.press(screen.getByRole('radio', { name: 'Ausente' }));

    await waitFor(() => expect(mockSet).toHaveBeenCalledWith('me', 'w1', 'away'));
  });

  it('volver a Normal manda null', async () => {
    mockModes.mockResolvedValue([{ member_id: 'me', mode: 'busy' }] as never);
    await wrap(<AvailabilityPicker weekId="w1" memberId="me" memberName="Mamá" isSelf />);
    await open();
    expect(await screen.findByText(/son opcionales/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Normal' }));

    await waitFor(() => expect(mockSet).toHaveBeenCalledWith('me', 'w1', null));
  });

  it('muestra el modo de un niño cuando lo cambia un adulto', async () => {
    mockModes.mockResolvedValue([]);
    await wrap(<AvailabilityPicker weekId="w1" memberId="kid" memberName="Mica" isSelf={false} />);
    expect(await screen.findByText('Semana de Mica')).toBeOnTheScreen();
  });
});

describe('Intercambios pendientes', () => {
  const swap = {
    id: 's1',
    week_id: 'w1',
    proposed_by: 'dad',
    from: {
      member_id: 'dad',
      quota: 1,
      tasks: { name: 'Barrer', icon: null },
      members: { display_name: 'Papá' },
    },
    to: {
      member_id: 'me',
      quota: 1,
      tasks: { name: 'Cocinar', icon: null },
      members: { display_name: 'Mamá' },
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockRespond.mockResolvedValue(undefined);
  });

  it('muestra la propuesta que recibo y la acepta', async () => {
    mockPending.mockResolvedValue([swap] as never);
    await wrap(<SwapsSection weekId="w1" memberId="me" />);
    expect(
      await screen.findByText(/Papá te propone: te da Barrer y vos le das Cocinar/),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Aceptar' }));

    await waitFor(() => expect(mockRespond).toHaveBeenCalledWith('s1', true));
  });

  it('la puede rechazar', async () => {
    mockPending.mockResolvedValue([swap] as never);
    await wrap(<SwapsSection weekId="w1" memberId="me" />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Rechazar' }));

    await waitFor(() => expect(mockRespond).toHaveBeenCalledWith('s1', false));
  });

  it('la que yo propuse queda en espera, sin botones', async () => {
    mockPending.mockResolvedValue([swap] as never);
    await wrap(<SwapsSection weekId="w1" memberId="dad" />);
    expect(await screen.findByText(/Esperando a Mamá/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Aceptar' })).toBeNull();
  });

  it('si lo propuse yo para un niño, no puedo aceptarlo en su nombre: solo retirarlo', async () => {
    mockPending.mockResolvedValue([{ ...swap, to: { ...swap.to, member_id: 'kid' } }] as never);
    await wrap(<SwapsSection weekId="w1" memberId="kid" accountMemberId="dad" />);
    expect(await screen.findByText(/Esperando a Mamá/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Aceptar' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Retirar propuesta' }));
    await waitFor(() => expect(mockRespond).toHaveBeenCalledWith('s1', false));
  });

  it('no muestra nada si no hay intercambios mios', async () => {
    mockPending.mockResolvedValue([swap] as never);
    await wrap(<SwapsSection weekId="w1" memberId="otra" />);
    await waitFor(() => expect(mockPending).toHaveBeenCalled());
    expect(screen.queryByText('Intercambios')).toBeNull();
  });
});
