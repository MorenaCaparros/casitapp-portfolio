import { useEffect } from 'react';

import { appStorage } from '@/lib/appStorage';
import { QUERY_CACHE_KEY, queryClient } from '@/lib/queryClient';
import { supabase } from '@/lib/supabase';
import { useProfileStore } from '@/stores/profile';
import { useSessionStore } from '@/stores/session';

/** Lee la sesión guardada y la mantiene sincronizada con Supabase Auth. Se usa una sola vez, en la raíz. */
export function useAuthBootstrap() {
  const setSession = useSessionStore((s) => s.setSession);
  const setReady = useSessionStore((s) => s.setReady);

  useEffect(() => {
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      useProfileStore.getState().restoreFor(data.session?.user.id ?? null);
      setReady();
    });

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      if (event === 'SIGNED_IN') useProfileStore.getState().restoreFor(session?.user.id ?? null);
      if (event === 'SIGNED_OUT') {
        queryClient.clear();
        // Los datos de la casa no quedan en el celular al cerrar sesión.
        appStorage.removeItem(QUERY_CACHE_KEY);
        useProfileStore.getState().restoreFor(null);
      }
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [setSession, setReady]);
}
