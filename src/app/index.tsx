import { Redirect } from 'expo-router';
import { useEffect } from 'react';

import { Loading } from '@/components/Loading';
import { useMembership } from '@/features/household/hooks';
import { usePendingInvite } from '@/features/invite/pending';
import { useSessionStore } from '@/stores/session';

// Punto de entrada: manda a cada persona a donde corresponde según su estado.
export default function Index() {
  const session = useSessionStore((s) => s.session);
  const membership = useMembership();
  const pendingCode = usePendingInvite((s) => s.code);
  const hasHousehold = !!membership.data;

  // Quien ya tiene hogar no necesita una invitación pendiente: se descarta.
  useEffect(() => {
    if (hasHousehold && pendingCode) usePendingInvite.getState().set(null);
  }, [hasHousehold, pendingCode]);

  if (!session) return <Redirect href="/login" />;
  if (membership.isPending) return <Loading />;
  if (hasHousehold) return <Redirect href="/home" />;
  // Con cuenta pero sin hogar: si llegó por un enlace o QR, directo a unirse con el código ya cargado.
  return <Redirect href={pendingCode ? '/join' : '/welcome'} />;
}
