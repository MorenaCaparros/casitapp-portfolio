import * as Linking from 'expo-linking';
import { Redirect } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';

import { Loading } from '@/components/Loading';
import { startRecoverySession } from '@/features/auth/api';
import { parseRecoveryLink } from '@/features/auth/recovery';
import { isSigningInWithBrowser } from '@/features/auth/social';

/**
 * Vuelta a la app: del login con Google (el código lo canjea quien abrió el navegador) o del mail que confirma
 * la cuenta (se canjea acá). Si no se puede, la cuenta igual queda confirmada y se entra con la contraseña.
 */
export default function AuthCallback() {
  const url = Linking.useLinkingURL();
  const link = useMemo(() => parseRecoveryLink(url), [url]);
  const [done, setDone] = useState(false);
  const exchange = link?.kind === 'code' && !isSigningInWithBrowser() ? link : null;

  useEffect(() => {
    if (!exchange) return;
    void startRecoverySession(exchange)
      .catch(() => {})
      .finally(() => setDone(true));
  }, [exchange]);

  if (!url || (exchange && !done)) return <Loading />;
  return <Redirect href="/" />;
}
