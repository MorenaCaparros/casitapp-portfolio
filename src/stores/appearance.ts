import { Appearance } from 'react-native';
import { create } from 'zustand';

import { appStorage } from '@/lib/appStorage';
import { accentIds, DEFAULT_ACCENT, type AccentId } from '@/theme/palette';

export type ColorMode = 'auto' | 'light' | 'dark';

const STORAGE_KEY = 'appearance.v1';
const MODES: ColorMode[] = ['auto', 'light', 'dark'];

type AppearanceState = {
  accent: AccentId;
  mode: ColorMode;
  setAccent: (accent: AccentId) => void;
  setMode: (mode: ColorMode) => void;
  /** Lee lo guardado en este celular (al abrir la app, con el almacenamiento ya listo). */
  restore: () => void;
};

function save(accent: AccentId, mode: ColorMode) {
  appStorage.setItem(STORAGE_KEY, JSON.stringify({ accent, mode }));
}

/** Que la barra de estado y los diálogos del sistema también sigan al modo elegido. */
function applyNativeScheme(mode: ColorMode) {
  try {
    Appearance.setColorScheme(mode === 'auto' ? 'unspecified' : mode);
  } catch {
    // En algunas plataformas no se puede forzar: igual la app usa su propio modo.
  }
}

/** La gama y el modo son preferencias de ESTE celular (no de la cuenta). */
export const useAppearanceStore = create<AppearanceState>((set, get) => ({
  accent: DEFAULT_ACCENT,
  mode: 'auto',
  setAccent: (accent) => {
    set({ accent });
    save(accent, get().mode);
  },
  setMode: (mode) => {
    set({ mode });
    save(get().accent, mode);
    applyNativeScheme(mode);
  },
  restore: () => {
    try {
      const parsed = JSON.parse(appStorage.getItem(STORAGE_KEY) ?? 'null') as {
        accent?: string;
        mode?: string;
      } | null;
      const accent = accentIds.find((id) => id === parsed?.accent) ?? DEFAULT_ACCENT;
      const mode = MODES.find((m) => m === parsed?.mode) ?? 'auto';
      set({ accent, mode });
      applyNativeScheme(mode);
    } catch {
      set({ accent: DEFAULT_ACCENT, mode: 'auto' });
    }
  },
}));
