import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useSectionsStore } from '@/stores/sections';

type Props = {
  /** Clave para recordar en el celular si quedó abierta. */
  id: string;
  title: string;
  /** Texto corto a la derecha ("2 faltan", "✓", "5"). */
  hint?: string;
  defaultOpen?: boolean;
  /** Abierta sí o sí (por ejemplo mientras se busca). */
  forceOpen?: boolean;
  children: ReactNode;
};

/** Encabezado que abre y cierra su contenido. */
export function Section({ id, title, hint, defaultOpen = false, forceOpen, children }: Props) {
  // El valor inicial queda fijo: marcar una tarea no tiene que cerrar la sección bajo el dedo.
  const [initial] = useState(defaultOpen);
  const saved = useSectionsStore((s) => s.open[id]);
  const open = forceOpen || (saved ?? initial);

  return (
    <View className="gap-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={hint ? `${title}, ${hint}` : title}
        accessibilityState={{ expanded: open }}
        onPress={() => useSectionsStore.getState().setOpen(id, !open)}
        className="min-h-12 flex-row items-center gap-2"
      >
        <Text className="w-4 text-base text-ink-faint">{open ? '▾' : '▸'}</Text>
        <Text className="flex-1 text-base font-semibold text-ink">{title}</Text>
        {hint ? <Text className="text-sm text-ink-faint">{hint}</Text> : null}
      </Pressable>
      {open ? children : null}
    </View>
  );
}
