import { Pressable, Text } from 'react-native';

type Props = { icon: string; label: string; onPress: () => void; accessibilityLabel?: string };

/** Acceso rápido en mosaico (ícono grande y una palabra). */
export function ActionTile({ icon, label, onPress, accessibilityLabel }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      className="min-h-24 flex-1 items-center justify-center gap-1 rounded-3xl border border-line bg-card px-3 py-4 active:bg-muted"
    >
      <Text className="text-3xl">{icon}</Text>
      <Text className="text-base font-semibold text-ink">{label}</Text>
    </Pressable>
  );
}
