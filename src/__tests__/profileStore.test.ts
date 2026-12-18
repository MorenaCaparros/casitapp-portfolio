import { createMemoryStorage, setAppStorage } from '@/lib/appStorage';
import { useProfileStore } from '@/stores/profile';
import { useSessionStore } from '@/stores/session';

const login = (userId: string | null) =>
  useSessionStore.setState({ session: userId ? ({ user: { id: userId } } as never) : null });

describe('perfil activo (modo niño)', () => {
  beforeEach(() => {
    setAppStorage(createMemoryStorage());
    useProfileStore.setState({ activeMemberId: null });
  });

  it('cerrar la app NO saca del perfil del niño: al volver sigue ahí (hace falta el PIN)', () => {
    login('mama');
    useProfileStore.getState().setActiveMemberId('mica');

    // "Cerrar la app": se pierde la memoria, queda lo guardado en el celular.
    useProfileStore.setState({ activeMemberId: null });
    useProfileStore.getState().restoreFor('mama');

    expect(useProfileStore.getState().activeMemberId).toBe('mica');
  });

  it('volver al perfil propio (con PIN) también queda guardado', () => {
    login('mama');
    useProfileStore.getState().setActiveMemberId('mica');
    useProfileStore.getState().setActiveMemberId(null);
    useProfileStore.getState().restoreFor('mama');
    expect(useProfileStore.getState().activeMemberId).toBeNull();
  });

  it('cada cuenta tiene el suyo', () => {
    login('mama');
    useProfileStore.getState().setActiveMemberId('mica');
    useProfileStore.getState().restoreFor('papa');
    expect(useProfileStore.getState().activeMemberId).toBeNull();
  });

  it('sin sesión no hay perfil activo', () => {
    useProfileStore.getState().restoreFor(null);
    expect(useProfileStore.getState().activeMemberId).toBeNull();
  });
});
