import { create } from 'zustand';

import { appStorage } from '@/lib/appStorage';
import { useSessionStore } from '@/stores/session';

const storageKey = (userId: string) => `profile.active.${userId}`;

type ProfileState = {
  /** Perfil que está usando el celular ahora (un niño, por ejemplo). null = el de la cuenta. */
  activeMemberId: string | null;
  setActiveMemberId: (id: string | null) => void;
  /** Recupera el perfil activo guardado de esta cuenta (al abrir la app). */
  restoreFor: (userId: string | null) => void;
};

/**
 * Se guarda en el celular a propósito: si viviera solo en memoria, un chico cerraría la app y volvería al
 * perfil del adulto sin el PIN. Para salir del perfil de un niño siempre hace falta el PIN.
 */
export const useProfileStore = create<ProfileState>((set) => ({
  activeMemberId: null,
  setActiveMemberId: (activeMemberId) => {
    const userId = useSessionStore.getState().session?.user.id;
    if (userId) {
      if (activeMemberId) appStorage.setItem(storageKey(userId), activeMemberId);
      else appStorage.removeItem(storageKey(userId));
    }
    set({ activeMemberId });
  },
  restoreFor: (userId) =>
    set({ activeMemberId: userId ? appStorage.getItem(storageKey(userId)) : null }),
}));
