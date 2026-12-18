import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/lib/i18n';
import CreateHousehold from '@/app/(onboarding)/create';
import { createHousehold, loadDefaultCatalog } from '@/features/household/api';
import { LoadDefaultsButton } from '@/features/household/LoadDefaultsButton';

jest.mock('@/features/household/api', () => ({
  createHousehold: jest.fn(),
  loadDefaultCatalog: jest.fn(),
}));
const mockCreate = jest.mocked(createHousehold);
const mockLoad = jest.mocked(loadDefaultCatalog);

const wrap = (ui: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

describe('tareas y recompensas sugeridas', () => {
  beforeEach(() => jest.clearAllMocks());

  it('al crear el hogar vienen cargadas por defecto', async () => {
    mockCreate.mockResolvedValue('h1');
    await wrap(<CreateHousehold />);
    expect(screen.getByLabelText('Empezar con tareas y recompensas sugeridas')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Nombre del hogar'), 'Casa');
    await fireEvent.changeText(screen.getByLabelText('Tu nombre'), 'Ana');
    await fireEvent.press(screen.getByRole('button', { name: 'Crear hogar' }));
    await waitFor(() =>
      expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ withDefaults: true })),
    );
  });

  it('se puede elegir empezar vacío', async () => {
    mockCreate.mockResolvedValue('h1');
    await wrap(<CreateHousehold />);
    await fireEvent(
      screen.getByLabelText('Empezar con tareas y recompensas sugeridas'),
      'valueChange',
      false,
    );
    await fireEvent.changeText(screen.getByLabelText('Nombre del hogar'), 'Casa');
    await fireEvent.changeText(screen.getByLabelText('Tu nombre'), 'Ana');
    await fireEvent.press(screen.getByRole('button', { name: 'Crear hogar' }));
    await waitFor(() =>
      expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ withDefaults: false })),
    );
  });

  it('un hogar vacío puede cargarlas después y se avisa cuántas se agregaron', async () => {
    mockLoad.mockResolvedValue(26);
    await wrap(<LoadDefaultsButton householdId="h1" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Cargar las sugeridas' }));
    await waitFor(() => expect(mockLoad).toHaveBeenCalledWith('h1'));
    expect(await screen.findByText('Listo: se agregaron 26.')).toBeOnTheScreen();
  });

  it('si la base lo rechaza (no es administrador) muestra el motivo', async () => {
    mockLoad.mockRejectedValue({ code: '42501', message: 'No autorizado' });
    await wrap(<LoadDefaultsButton householdId="h1" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Cargar las sugeridas' }));
    expect(await screen.findByText('No autorizado')).toBeOnTheScreen();
  });
});
