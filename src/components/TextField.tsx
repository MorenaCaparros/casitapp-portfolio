import { Text, TextInput, type TextInputProps, View } from 'react-native';

import { useThemeColors } from '@/theme/theme';

type Props = TextInputProps & { label: string; error?: string | null; hint?: string };

export function TextField({ label, error, hint, ...inputProps }: Props) {
  const colors = useThemeColors();
  return (
    <View className="gap-1">
      <Text className="text-sm font-medium text-ink">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors['ink-faint']}
        className={`min-h-12 rounded-xl border bg-card px-4 py-3 text-base text-ink ${error ? 'border-danger' : 'border-line'}`}
        {...inputProps}
      />
      {hint && !error ? <Text className="text-xs text-ink-faint">{hint}</Text> : null}
      {error ? <Text className="text-sm text-danger-ink">{error}</Text> : null}
    </View>
  );
}
