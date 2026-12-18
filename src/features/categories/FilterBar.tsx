import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { useThemeColors } from '@/theme/theme';

/** Buscador y categorías (chips). `category = null` es "Todas". */
export function FilterBar({
  query,
  onQuery,
  category,
  onCategory,
  categories,
  labelFor,
}: {
  query: string;
  onQuery: (value: string) => void;
  category: string | null;
  onCategory: (value: string | null) => void;
  categories: string[];
  labelFor: (category: string) => string;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const chip = (value: string | null, label: string) => {
    const selected = category === value;
    return (
      <Pressable
        key={value ?? 'all'}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={label}
        onPress={() => onCategory(value)}
        className={`min-h-10 justify-center rounded-full border px-4 ${selected ? 'border-brand bg-brand-soft' : 'border-line bg-card'}`}
      >
        <Text className={`text-sm ${selected ? 'font-semibold text-brand-ink' : 'text-ink'}`}>
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View className="gap-2">
      <TextInput
        accessibilityLabel={t('filters.search')}
        placeholder={t('filters.search')}
        placeholderTextColor={colors['ink-faint']}
        value={query}
        onChangeText={onQuery}
        autoCorrect={false}
        returnKeyType="search"
        className="min-h-12 rounded-xl border border-line bg-card px-4 py-3 text-base text-ink"
      />
      {categories.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-2"
        >
          {chip(null, t('filters.all'))}
          {categories.map((c) => chip(c, labelFor(c)))}
        </ScrollView>
      ) : null}
    </View>
  );
}
