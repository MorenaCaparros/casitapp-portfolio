import { create } from 'zustand';

import { appStorage } from '@/lib/appStorage';
import { normalizeCode } from '@/features/invite/link';

const KEY = 'invite.pending';

type PendingInviteState = {
  code: string | null;
  set: (code: string | null) => void;
  restore: () => void;
};

/**
 * Código de una invitación que llegó por enlace o QR antes de que la persona tuviera cuenta u hogar.
 * Se guarda en el celular para no perderlo si cierra la app mientras se registra.
 */
export const usePendingInvite = create<PendingInviteState>((set) => ({
  code: null,
  set: (code) => {
    if (code) appStorage.setItem(KEY, code);
    else appStorage.removeItem(KEY);
    set({ code });
  },
  restore: () => set({ code: normalizeCode(appStorage.getItem(KEY)) }),
}));
