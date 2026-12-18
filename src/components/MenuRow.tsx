import { Pressable, Text, View } from 'react-native';

type Props = { icon: string; label: string; onPress: () => void };

/** Fila de una lista de opciones (ícono, texto y flecha). Reemplaza a una pila de botones. */
export function MenuRow({ icon, label, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="min-h-14 flex-row items-center gap-3 rounded-2xl px-2 active:bg-muted"
    >
      <View className="h-10 w-10 items-center justify-center rounded-xl bg-brand-soft">
        <Text className="text-xl">{icon}</Text>
      </View>
      <Text className="flex-1 text-base font-medium text-ink">{label}</Text>
      <Text className="text-xl text-ink-faint">›</Text>
    </Pressable>
  );
}
