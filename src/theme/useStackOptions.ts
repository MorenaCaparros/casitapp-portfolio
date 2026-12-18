import { useThemeColors } from '@/theme/theme';

/** Encabezado y fondo de las pantallas con los colores de la paleta. */
export function useStackOptions() {
  const colors = useThemeColors();
  return {
    headerStyle: { backgroundColor: colors.canvas },
    headerTintColor: colors.ink,
    headerTitleStyle: { fontWeight: '700' as const },
    headerShadowVisible: false,
    contentStyle: { backgroundColor: colors.canvas },
  };
}
