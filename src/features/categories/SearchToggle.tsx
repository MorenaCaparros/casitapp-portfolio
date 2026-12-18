import { useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { FilterBar } from '@/features/categories/FilterBar';

/** La lupa: el buscador y las categorías aparecen solo cuando se piden. Al cerrarla se saca el filtro. */
export function SearchToggle(props: ComponentProps<typeof FilterBar>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  function toggle() {
    if (open) {
      props.onQuery('');
      props.onCategory(null);
    }
    setOpen(!open);
  }

  return (
    <View className="gap-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={open ? t('filters.close') : t('filters.open')}
        accessibilityState={{ expanded: open }}
        onPress={toggle}
        className="min-h-11 flex-row items-center justify-end gap-2"
      >
        <Text className="text-sm font-medium text-brand-ink">
          {open ? `✕ ${t('filters.close')}` : `🔍 ${t('filters.open')}`}
        </Text>
      </Pressable>
      {open ? <FilterBar {...props} /> : null}
    </View>
  );
}
