import type { ReactNode } from 'react';
import { View } from 'react-native';

/** Tarjeta: agrupa contenido relacionado sobre el fondo. */
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <View className={`gap-3 rounded-3xl border border-line bg-card p-4 ${className}`}>
      {children}
    </View>
  );
}
