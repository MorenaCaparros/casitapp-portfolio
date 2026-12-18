import { create } from 'zustand';

import { appStorage } from '@/lib/appStorage';

const STORAGE_KEY = 'lock.v1';

type LockState = {
  /** Preferencia de ESTE celular: pedir su desbloqueo para entrar. */
  enabled: boolean;
  locked: boolean;
  setEnabled: (enabled: boolean) => void;
  lock: () => void;
  unlock: () => void;
  /** Al abrir la app (con el almacenamiento listo): si está activado, arranca bloqueada. */
  restore: () => void;
};

export const useLockStore = create<LockState>((set, get) => ({
  enabled: false,
  locked: false,
  setEnabled: (enabled) => {
    appStorage.setItem(STORAGE_KEY, enabled ? '1' : '0');
    set({ enabled, locked: false });
  },
  lock: () => {
    if (get().enabled) set({ locked: true });
  },
  unlock: () => set({ locked: false }),
  restore: () => {
    const enabled = appStorage.getItem(STORAGE_KEY) === '1';
    set({ enabled, locked: enabled });
  },
}));
