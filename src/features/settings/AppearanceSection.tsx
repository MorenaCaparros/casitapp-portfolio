import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { Choice } from '@/components/Choice';
import { useAppearanceStore, type ColorMode } from '@/stores/appearance';
import { accentIds, accents, type AccentId } from '@/theme/palette';
import { useScheme } from '@/theme/theme';

/** Elegir la gama de color y el modo (claro, oscuro o como el celular). Se guarda en este celular. */
export function AppearanceSection() {
  const { t } = useTranslation();
  const scheme = useScheme();
  const accent = useAppearanceStore((s) => s.accent);
  const mode = useAppearanceStore((s) => s.mode);
  const setAccent = useAppearanceStore((s) => s.setAccent);
  const setMode = useAppearanceStore((s) => s.setMode);

  return (
    <View className="gap-4">
      <Text className="text-lg font-semibold text-ink">{t('settings.appearance')}</Text>

      <View className="gap-2">
        <Text className="text-sm font-medium text-ink-soft">{t('settings.accent')}</Text>
        <View className="flex-row flex-wrap gap-3">
          {accentIds.map((id: AccentId) => {
            const selected = id === accent;
            return (
              <Pressable
                key={id}
                accessibilityRole="radio"
                accessibilityLabel={t(`settings.accents.${id}`)}
                accessibilityState={{ selected }}
                onPress={() => setAccent(id)}
                className="items-center gap-1"
              >
                <View
                  style={{ backgroundColor: accents[id][scheme].brand }}
                  className={`h-14 w-14 items-center justify-center rounded-full border-4 ${selected ? 'border-ink' : 'border-transparent'}`}
                >
                  {selected ? <Text className="text-xl font-bold text-on-brand">✓</Text> : null}
                </View>
                <Text
                  className={`text-xs ${selected ? 'font-semibold text-ink' : 'text-ink-soft'}`}
                >
                  {t(`settings.accents.${id}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Choice<ColorMode>
        label={t('settings.mode')}
        value={mode}
        onChange={setMode}
        options={(['auto', 'light', 'dark'] as const).map((value) => ({
          value,
          label: t(`settings.modes.${value}`),
        }))}
      />
    </View>
  );
}
