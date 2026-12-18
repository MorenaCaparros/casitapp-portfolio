import { sessionStorage } from '@/lib/sessionStorage';

const mockStore = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    if (value.length > 2048) throw new Error('Value too large');
    mockStore.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockStore.delete(key);
  }),
}));

describe('sessionStorage (almacenamiento seguro en trozos)', () => {
  beforeEach(() => mockStore.clear());

  it('guarda y recupera una sesión más grande que el límite de SecureStore', async () => {
    const session = JSON.stringify({
      access_token: 'x'.repeat(5000),
      refresh_token: 'y'.repeat(300),
    });
    await sessionStorage.setItem('sb-session', session);
    expect(await sessionStorage.getItem('sb-session')).toBe(session);
    expect(mockStore.size).toBeGreaterThan(2);
  });

  it('devuelve null si no hay nada guardado', async () => {
    expect(await sessionStorage.getItem('nada')).toBeNull();
  });

  it('al guardar de nuevo no deja trozos viejos', async () => {
    await sessionStorage.setItem('k', 'a'.repeat(5000));
    await sessionStorage.setItem('k', 'corto');
    expect(await sessionStorage.getItem('k')).toBe('corto');
    expect(mockStore.size).toBe(2); // un trozo + el contador
  });

  it('borra todos los trozos', async () => {
    await sessionStorage.setItem('k', 'a'.repeat(5000));
    await sessionStorage.removeItem('k');
    expect(await sessionStorage.getItem('k')).toBeNull();
    expect(mockStore.size).toBe(0);
  });
});
