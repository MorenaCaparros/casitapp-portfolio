import { ActivityIndicator, View } from 'react-native';

import { useThemeColors } from '@/theme/theme';

export function Loading() {
  const colors = useThemeColors();
  return (
    <View className="flex-1 items-center justify-center bg-canvas">
      <ActivityIndicator size="large" color={colors.brand} />
    </View>
  );
}
