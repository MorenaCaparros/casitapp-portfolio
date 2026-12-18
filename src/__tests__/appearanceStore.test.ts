import { Appearance } from 'react-native';

import { createMemoryStorage, setAppStorage } from '@/lib/appStorage';
import { useAppearanceStore } from '@/stores/appearance';
import { DEFAULT_ACCENT } from '@/theme/palette';

describe('apariencia (gama y modo)', () => {
  let setScheme: jest.SpyInstance;

  beforeEach(() => {
    setAppStorage(createMemoryStorage());
    useAppearanceStore.setState({ accent: DEFAULT_ACCENT, mode: 'auto' });
    setScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => undefined);
  });
  afterEach(() => setScheme.mockRestore());

  it('arranca con la gama por defecto y el modo del celular', () => {
    expect(useAppearanceStore.getState()).toMatchObject({ accent: 'violeta', mode: 'auto' });
  });

  it('lo elegido sobrevive a cerrar la app', () => {
    useAppearanceStore.getState().setAccent('oceano');
    useAppearanceStore.getState().setMode('dark');

    useAppearanceStore.setState({ accent: DEFAULT_ACCENT, mode: 'auto' }); // "cerrar la app"
    useAppearanceStore.getState().restore();

    expect(useAppearanceStore.getState()).toMatchObject({ accent: 'oceano', mode: 'dark' });
  });

  it('un modo forzado se aplica también a la barra de estado y los diálogos del sistema', () => {
    useAppearanceStore.getState().setMode('dark');
    expect(setScheme).toHaveBeenLastCalledWith('dark');
    useAppearanceStore.getState().setMode('auto');
    expect(setScheme).toHaveBeenLastCalledWith('unspecified');
  });

  it('si lo guardado no se puede leer o es de una gama que ya no existe, vuelve a lo de siempre', () => {
    const storage = createMemoryStorage();
    setAppStorage(storage);
    storage.setItem('appearance.v1', JSON.stringify({ accent: 'fucsia-fluor', mode: 'sepia' }));
    useAppearanceStore.getState().restore();
    expect(useAppearanceStore.getState()).toMatchObject({ accent: 'violeta', mode: 'auto' });

    storage.setItem('appearance.v1', '{no es json');
    useAppearanceStore.getState().restore();
    expect(useAppearanceStore.getState()).toMatchObject({ accent: 'violeta', mode: 'auto' });
  });
});
