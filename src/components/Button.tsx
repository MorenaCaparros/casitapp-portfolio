import { ActivityIndicator, Pressable, Text } from 'react-native';

import { useThemeColors } from '@/theme/theme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

type Props = {
  title: string;
  onPress: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
};

const containerStyles: Record<Variant, string> = {
  primary: 'bg-brand active:bg-brand-strong',
  secondary: 'bg-brand-soft active:opacity-70',
  ghost: 'bg-transparent active:bg-muted',
  danger: 'bg-danger active:bg-danger-strong',
};

const textStyles: Record<Variant, string> = {
  primary: 'text-on-brand',
  secondary: 'text-brand-ink',
  ghost: 'text-ink-soft',
  danger: 'text-on-danger',
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  accessibilityLabel,
}: Props) {
  const colors = useThemeColors();
  const inactive = disabled || loading;
  const spinner =
    variant === 'primary'
      ? colors['on-brand']
      : variant === 'danger'
        ? colors['on-danger']
        : colors['brand-ink'];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      className={`min-h-12 items-center justify-center rounded-2xl px-5 py-3 ${containerStyles[variant]} ${inactive ? 'opacity-50' : ''}`}
    >
      {loading ? (
        <ActivityIndicator color={spinner} />
      ) : (
        <Text className={`text-base font-semibold ${textStyles[variant]}`}>{title}</Text>
      )}
    </Pressable>
  );
}
