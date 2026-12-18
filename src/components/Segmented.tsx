import { Pressable, Text, View } from 'react-native';

type Option<T extends string> = { value: T; label: string };

/** Selector en una sola fila, para cambiar de vista (en formularios se usa `Choice`). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      className="flex-row flex-wrap gap-1 rounded-2xl bg-muted p-1"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            className={`min-h-11 flex-1 items-center justify-center rounded-xl px-3 ${selected ? 'bg-card' : ''}`}
          >
            <Text
              numberOfLines={1}
              className={`text-sm ${selected ? 'font-semibold text-brand-ink' : 'text-ink-soft'}`}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
