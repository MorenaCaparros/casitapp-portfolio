import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text } from 'react-native';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';

/**
 * Deslizar hacia la izquierda muestra "Eliminar"; borrar pide dos gestos a propósito (deslizar y tocar).
 */
export function SwipeToDelete({
  children,
  label,
  onDelete,
}: {
  children: React.ReactNode;
  /** Nombre de lo que se elimina, para el lector de pantalla. */
  label: string;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const ref = useRef<SwipeableMethods>(null);

  return (
    <ReanimatedSwipeable
      ref={ref}
      friction={2}
      rightThreshold={40}
      overshootRight={false}
      renderRightActions={() => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('common.delete')}: ${label}`}
          onPress={() => {
            ref.current?.close();
            onDelete();
          }}
          className="ml-2 min-w-24 items-center justify-center rounded-2xl bg-danger px-4"
        >
          <Text className="text-base font-semibold text-on-brand">{t('common.delete')}</Text>
        </Pressable>
      )}
    >
      {children}
    </ReanimatedSwipeable>
  );
}
