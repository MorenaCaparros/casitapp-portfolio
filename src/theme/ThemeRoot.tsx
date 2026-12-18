import type { ReactNode } from 'react';
import { View } from 'react-native';

import { themeVars, useAccent, useScheme } from '@/theme/theme';

/** Aplica los colores del modo actual (claro u oscuro) a toda la app. */
export function ThemeRoot({ children }: { children: ReactNode }) {
  const scheme = useScheme();
  const accent = useAccent();
  return (
    <View style={[{ flex: 1 }, themeVars[scheme][accent]]} className="bg-canvas">
      {children}
    </View>
  );
}
