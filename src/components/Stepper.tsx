import { Pressable, Text, View } from 'react-native';

type Props = {
  label: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
  decreaseLabel?: string;
  increaseLabel?: string;
};

/** Botón redondo de 44×44 para sumar o restar. */
export function RoundButton({
  symbol,
  label,
  disabled,
  onPress,
}: {
  symbol: string;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="h-11 w-11 items-center justify-center rounded-full border border-line active:bg-muted"
      style={{ opacity: disabled ? 0.4 : 1 }}
    >
      <Text className="text-xl text-ink">{symbol}</Text>
    </Pressable>
  );
}

/** Contador con − y + (áreas táctiles de 44×44). */
export function Stepper({
  label,
  value,
  min = 0,
  max = 99,
  onChange,
  decreaseLabel,
  increaseLabel,
}: Props) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <Text className="flex-1 text-base text-ink">{label}</Text>
      <View className="flex-row items-center gap-2">
        <RoundButton
          symbol="−"
          label={decreaseLabel ?? `− ${label}`}
          disabled={value <= min}
          onPress={() => onChange(value - 1)}
        />
        <Text
          accessibilityLabel={`${label}: ${value}`}
          className="min-w-8 text-center text-lg font-semibold text-ink"
        >
          {value}
        </Text>
        <RoundButton
          symbol="+"
          label={increaseLabel ?? `+ ${label}`}
          disabled={value >= max}
          onPress={() => onChange(value + 1)}
        />
      </View>
    </View>
  );
}
