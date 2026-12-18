import { Screen } from '@/components/Screen';
import { VouchersPanel } from '@/features/rewards/VouchersPanel';

// Ruta propia porque la abren las notificaciones; el contenido es el mismo de la pestaña Premios.
export default function Vouchers() {
  return (
    <Screen>
      <VouchersPanel />
    </Screen>
  );
}
