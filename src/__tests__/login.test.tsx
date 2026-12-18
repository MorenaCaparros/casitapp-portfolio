import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/lib/i18n';
import Login from '@/app/(auth)/login';
import { signIn, signUp } from '@/features/auth/api';
import { fetchProviders, signInWithGoogle } from '@/features/auth/social';

jest.mock('@/features/auth/api', () => ({
  signIn: jest.fn(),
  signUp: jest.fn(),
  signOut: jest.fn(),
}));

jest.mock('@/features/auth/social', () => ({
  fetchProviders: jest.fn(),
  loadAppleAuth: () => null,
  signInWithApple: jest.fn(),
  signInWithGoogle: jest.fn(),
}));

const mockProviders = jest.mocked(fetchProviders);
const mockGoogle = jest.mocked(signInWithGoogle);
const mockSignIn = jest.mocked(signIn);
const mockSignUp = jest.mocked(signUp);

async function renderLogin() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <Login />
    </QueryClientProvider>,
  );
}

describe('Pantalla de login', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockProviders.mockResolvedValue({ google: false, apple: false });
  });

  it('no ofrece Google si no está activado en el servidor', async () => {
    await renderLogin();
    await waitFor(() => expect(mockProviders).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Continuar con Google' })).toBeNull();
  });

  it('con Google activado se puede entrar con un toque', async () => {
    mockProviders.mockResolvedValue({ google: true, apple: false });
    mockGoogle.mockResolvedValue('done');
    await renderLogin();
    await fireEvent.press(await screen.findByRole('button', { name: 'Continuar con Google' }));
    await waitFor(() => expect(mockGoogle).toHaveBeenCalledTimes(1));
  });

  it('no llama al servidor si faltan datos y muestra los errores', async () => {
    await renderLogin();
    await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Ese email no parece válido.')).toBeOnTheScreen();
    expect(screen.getByText('Completá este dato.')).toBeOnTheScreen();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('entra con email y contraseña', async () => {
    mockSignIn.mockResolvedValue({} as never);
    await renderLogin();
    await fireEvent.changeText(screen.getByLabelText('Email'), 'mama@casitapp.test');
    await fireEvent.changeText(screen.getByLabelText('Contraseña'), 'casitapp123');
    await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() =>
      expect(mockSignIn).toHaveBeenCalledWith('mama@casitapp.test', 'casitapp123'),
    );
  });

  it('traduce el error de credenciales incorrectas', async () => {
    mockSignIn.mockRejectedValue({
      code: 'invalid_credentials',
      message: 'Invalid login credentials',
    });
    await renderLogin();
    await fireEvent.changeText(screen.getByLabelText('Email'), 'mama@casitapp.test');
    await fireEvent.changeText(screen.getByLabelText('Contraseña'), 'mala');
    await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('El email o la contraseña no son correctos.')).toBeOnTheScreen();
  });

  it('al crear cuenta exige 8 caracteres y avisa si hay que confirmar el email', async () => {
    mockSignUp.mockResolvedValue({ session: null } as never);
    await renderLogin();
    await fireEvent.press(screen.getByText('¿No tenés cuenta? Creá una'));
    await fireEvent.changeText(screen.getByLabelText('Email'), 'nueva@casitapp.test');
    await fireEvent.changeText(screen.getByLabelText('Contraseña'), '123');
    await fireEvent.press(screen.getByRole('button', { name: 'Crear cuenta' }));
    expect(
      await screen.findByText('La contraseña tiene que tener al menos 8 caracteres.'),
    ).toBeOnTheScreen();
    expect(mockSignUp).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Contraseña'), '12345678');
    await fireEvent.press(screen.getByRole('button', { name: 'Crear cuenta' }));
    expect(await screen.findByText(/Te mandamos un mail para confirmar/)).toBeOnTheScreen();
  });
});
