import { Pressable, Text } from 'react-native';

type Props = { icon: string; label: string; onPress: () => void };

/** Botón redondo con un ícono (área táctil de 44×44 como mínimo). */
export function IconButton({ icon, label, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="h-11 w-11 items-center justify-center rounded-full bg-card active:bg-muted"
    >
      <Text className="text-xl">{icon}</Text>
    </Pressable>
  );
}
