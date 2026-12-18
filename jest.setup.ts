// Mocks globales de los tests: nada de red ni de módulos nativos.
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

jest.mock('expo-crypto', () => {
  let counter = 0;
  return {
    randomUUID: () => `00000000-0000-4000-8000-${String((counter += 1)).padStart(12, '0')}`,
    getRandomBytes: (length: number) => new Uint8Array(length).fill(7),
  };
});

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

// El deslizable usa módulos nativos (worklets) que no existen en Jest: se simula mostrando la fila y la acción.
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const React = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({
      children,
      renderRightActions,
    }: {
      children: unknown;
      renderRightActions?: () => unknown;
    }) => React.createElement(View, null, children, renderRightActions?.()),
  };
});
