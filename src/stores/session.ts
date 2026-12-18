import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';

type SessionState = {
  session: Session | null;
  /** false hasta que se leyó la sesión guardada en el celular. */
  ready: boolean;
  setSession: (session: Session | null) => void;
  setReady: () => void;
};

export const useSessionStore = create<SessionState>((set) => ({
  session: null,
  ready: false,
  setSession: (session) => set({ session }),
  setReady: () => set({ ready: true }),
}));
