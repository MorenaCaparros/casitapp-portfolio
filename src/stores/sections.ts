import { create } from 'zustand';

import { appStorage } from '@/lib/appStorage';

const STORAGE_KEY = 'sections.v1';

type SectionsState = {
  /** Lo que la persona abrió o cerró en este celular. Lo que no está usa el valor inicial de la pantalla. */
  open: Record<string, boolean>;
  setOpen: (id: string, open: boolean) => void;
  restore: () => void;
};

export const useSectionsStore = create<SectionsState>((set, get) => ({
  open: {},
  setOpen: (id, value) => {
    const open = { ...get().open, [id]: value };
    set({ open });
    appStorage.setItem(STORAGE_KEY, JSON.stringify(open));
  },
  restore: () => {
    try {
      const parsed: unknown = JSON.parse(appStorage.getItem(STORAGE_KEY) ?? '{}');
      set({
        open: parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {},
      });
    } catch {
      set({ open: {} });
    }
  },
}));
