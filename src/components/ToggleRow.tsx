import { Switch, Text, View } from 'react-native';

import { useThemeColors } from '@/theme/theme';

type Props = { label: string; value: boolean; onChange: (value: boolean) => void };

export function ToggleRow({ label, value, onChange }: Props) {
  const colors = useThemeColors();
  return (
    <View className="min-h-12 flex-row items-center justify-between gap-3">
      <Text className="flex-1 text-base text-ink">{label}</Text>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.brand, false: colors.line }}
        thumbColor={colors['on-brand']}
      />
    </View>
  );
}
