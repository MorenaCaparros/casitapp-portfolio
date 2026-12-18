import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { Loading } from '@/components/Loading';
import { normalizeCode } from '@/features/invite/link';
import { usePendingInvite } from '@/features/invite/pending';

/**
 * Entrada de los enlaces `casitapp://invite/CODIGO` (y del QR). Guarda el código y sigue el camino normal:
 * sin cuenta → registrarse; con cuenta y sin hogar → unirse con el código ya cargado.
 */
export default function InviteLink() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const router = useRouter();

  useEffect(() => {
    usePendingInvite.getState().set(normalizeCode(code));
    router.replace('/');
  }, [code, router]);

  return <Loading />;
}
