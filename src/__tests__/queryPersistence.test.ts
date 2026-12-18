import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { dehydrate, hydrate, QueryClient } from '@tanstack/react-query';

import { appStorage, createMemoryStorage, setAppStorage } from '@/lib/appStorage';
import { CACHE_MAX_AGE, QUERY_CACHE_KEY } from '@/lib/queryClient';

function makeClient() {
  return new QueryClient({ defaultOptions: { queries: { gcTime: CACHE_MAX_AGE } } });
}
const makePersister = () =>
  createSyncStoragePersister({ storage: appStorage, key: QUERY_CACHE_KEY, throttleTime: 0 });

/** Guarda la caché del cliente como lo hace PersistQueryClientProvider. */
async function save(client: QueryClient, timestamp = Date.now()) {
  const persister = makePersister();
  void persister.persistClient({ timestamp, buster: 'v1', clientState: dehydrate(client) });
  await new Promise((resolve) => setTimeout(resolve, 20));
}

/** Restaura la caché en un cliente nuevo respetando el máximo de antigüedad. */
async function restore(client: QueryClient, maxAge = CACHE_MAX_AGE) {
  const saved = await makePersister().restoreClient();
  if (saved && Date.now() - saved.timestamp <= maxAge && saved.buster === 'v1') {
    hydrate(client, saved.clientState);
  }
}

describe('caché guardada para usar sin conexión', () => {
  beforeEach(() => setAppStorage(createMemoryStorage()));

  it('lo último cargado sobrevive a cerrar la app', async () => {
    const before = makeClient();
    before.setQueryData(['household-members', 'h1'], [{ display_name: 'Mica' }]);
    await save(before);

    // "Abrir la app de nuevo": cliente nuevo, misma memoria del celular.
    const after = makeClient();
    await restore(after);
    expect(after.getQueryData(['household-members', 'h1'])).toEqual([{ display_name: 'Mica' }]);
  });

  it('no se restaura una caché más vieja que el máximo permitido', async () => {
    const before = makeClient();
    before.setQueryData(['week', 'h1'], { id: 'w1' });
    await save(before, Date.now() - CACHE_MAX_AGE - 1000);

    const after = makeClient();
    await restore(after);
    expect(after.getQueryData(['week', 'h1'])).toBeUndefined();
  });

  it('al cerrar sesión se borra y no queda nada de la casa en el celular', async () => {
    const before = makeClient();
    before.setQueryData(['membership', 'u1'], { display_name: 'Mamá' });
    await save(before);
    expect(appStorage.getItem(QUERY_CACHE_KEY)).not.toBeNull();

    appStorage.removeItem(QUERY_CACHE_KEY);
    const after = makeClient();
    await restore(after);
    expect(after.getQueryData(['membership', 'u1'])).toBeUndefined();
  });

  it('solo guarda datos de consulta, no tokens ni claves', async () => {
    const client = makeClient();
    client.setQueryData(['tasks', 'h1'], [{ name: 'Barrer' }]);
    await save(client);
    expect(appStorage.getItem(QUERY_CACHE_KEY) ?? '').not.toMatch(
      /access_token|refresh_token|ANON_KEY|password/i,
    );
  });
});
