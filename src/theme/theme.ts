import { vars } from 'nativewind';
import { useColorScheme } from 'react-native';

import { useAppearanceStore } from '@/stores/appearance';
import {
  accentIds,
  hexToTriplet,
  resolvePalette,
  type AccentId,
  type ColorToken,
  type Scheme,
} from '@/theme/palette';

function toVars(scheme: Scheme, accent: AccentId) {
  return vars(
    Object.fromEntries(
      (Object.entries(resolvePalette(scheme, accent)) as [ColorToken, string][]).map(
        ([name, hex]) => [`--color-${name}`, hexToTriplet(hex)],
      ),
    ),
  );
}

/** Variables de color para cada combinación de modo y gama (se arman una sola vez). */
export const themeVars = Object.fromEntries(
  (['light', 'dark'] as const).map((scheme) => [
    scheme,
    Object.fromEntries(accentIds.map((accent) => [accent, toVars(scheme, accent)])),
  ]),
) as Record<Scheme, Record<AccentId, ReturnType<typeof toVars>>>;

/** Modo actual: el que eligió la persona, o el del celular si dejó "automático". */
export function useScheme(): Scheme {
  const system = useColorScheme() === 'dark' ? 'dark' : 'light';
  const mode = useAppearanceStore((s) => s.mode);
  return mode === 'auto' ? system : mode;
}

export function useAccent(): AccentId {
  return useAppearanceStore((s) => s.accent);
}

/** Colores en hexadecimal, para lo que no acepta clases (indicadores, encabezados, interruptores). */
export function useThemeColors() {
  return resolvePalette(useScheme(), useAccent());
}
