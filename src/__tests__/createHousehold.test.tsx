import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/lib/i18n';
import CreateHousehold from '@/app/(onboarding)/create';
import JoinHousehold from '@/app/(onboarding)/join';
import { acceptInvitation, createHousehold } from '@/features/household/api';

jest.mock('@/features/household/api', () => ({
  createHousehold: jest.fn(),
  acceptInvitation: jest.fn(),
}));

const mockCreate = jest.mocked(createHousehold);
const mockAccept = jest.mocked(acceptInvitation);

async function renderWithClient(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  await render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('Crear un hogar', () => {
  beforeEach(() => jest.clearAllMocks());

  it('pide nombre del hogar y tu nombre', async () => {
    await renderWithClient(<CreateHousehold />);
    await fireEvent.press(screen.getByRole('button', { name: 'Crear hogar' }));

    expect((await screen.findAllByText('Completá este dato.')).length).toBe(2);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('crea el hogar con la plantilla elegida', async () => {
    mockCreate.mockResolvedValue('household-id');
    await renderWithClient(<CreateHousehold />);
    await fireEvent.changeText(screen.getByLabelText('Nombre del hogar'), 'Casa Pérez');
    await fireEvent.changeText(screen.getByLabelText('Tu nombre'), 'Ana');
    await fireEvent.press(screen.getByRole('radio', { name: 'Pareja' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Crear hogar' }));

    await waitFor(() =>
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Casa Pérez', displayName: 'Ana', template: 'couple' }),
      ),
    );
  });

  it('muestra el mensaje de la base si algo falla', async () => {
    mockCreate.mockRejectedValue({ code: '23505', message: 'Esta cuenta ya pertenece a un hogar' });
    await renderWithClient(<CreateHousehold />);
    await fireEvent.changeText(screen.getByLabelText('Nombre del hogar'), 'Casa');
    await fireEvent.changeText(screen.getByLabelText('Tu nombre'), 'Ana');
    await fireEvent.press(screen.getByRole('button', { name: 'Crear hogar' }));

    expect(await screen.findByText('Esta cuenta ya pertenece a un hogar')).toBeOnTheScreen();
  });
});

describe('Unirme con un código', () => {
  beforeEach(() => jest.clearAllMocks());

  it('manda el código en mayúsculas y sin espacios', async () => {
    mockAccept.mockResolvedValue('member-id');
    await renderWithClient(<JoinHousehold />);
    await fireEvent.changeText(screen.getByLabelText('Código de invitación'), ' k7m2x9pq4a ');
    await fireEvent.changeText(screen.getByLabelText('Tu nombre'), 'Pablo');
    await fireEvent.press(screen.getByRole('button', { name: 'Unirme' }));

    await waitFor(() =>
      expect(mockAccept).toHaveBeenCalledWith({ code: 'K7M2X9PQ4A', displayName: 'Pablo' }),
    );
  });

  it('avisa cuando la invitación no sirve', async () => {
    mockAccept.mockRejectedValue({ code: '22023', message: 'Invitación inválida o vencida' });
    await renderWithClient(<JoinHousehold />);
    await fireEvent.changeText(screen.getByLabelText('Código de invitación'), 'MALCODIGO1');
    await fireEvent.changeText(screen.getByLabelText('Tu nombre'), 'Pablo');
    await fireEvent.press(screen.getByRole('button', { name: 'Unirme' }));

    expect(await screen.findByText('Invitación inválida o vencida')).toBeOnTheScreen();
  });
});
