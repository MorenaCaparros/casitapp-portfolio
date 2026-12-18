import { Pressable, Text, View } from 'react-native';

type Option<T extends string> = { value: T; label: string };
type Props<T extends string> = {
  label?: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
};

/** Lista de opciones excluyentes (una sola elegida). */
export function Choice<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <View className="gap-2" accessibilityRole="radiogroup">
      {label ? <Text className="text-sm font-medium text-ink">{label}</Text> : null}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            className={`min-h-12 justify-center rounded-xl border px-4 py-3 ${selected ? 'border-brand bg-brand-soft' : 'border-line'}`}
          >
            <Text className={`text-base ${selected ? 'font-semibold text-brand-ink' : 'text-ink'}`}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
