import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { TabIcon, type TabIconName } from '@/components/TabIcon';
import { useActiveMember } from '@/features/household/hooks';
import { useThemeColors } from '@/theme/theme';

const icon = (name: TabIconName, cut: string) =>
  function Icon({ color }: { color: unknown }) {
    return <TabIcon name={name} color={String(color)} cut={cut} />;
  };

/** Menú de abajo: Inicio · Tareas · Premios · Hogar (y Métricas). En el perfil de un niño solo lo básico. */
export default function TabsLayout() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { isChildMode } = useActiveMember();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors['ink-faint'],
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.line },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        sceneStyle: { backgroundColor: colors.canvas },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{ title: t('tabs.home'), tabBarIcon: icon('home', colors.card) }}
      />
      <Tabs.Screen
        name="semana"
        options={{ title: t('tabs.tasks'), tabBarIcon: icon('tasks', colors.card) }}
      />
      <Tabs.Screen
        name="premios"
        options={{ title: t('tabs.rewards'), tabBarIcon: icon('rewards', colors.card) }}
      />
      <Tabs.Screen
        name="metricas"
        options={{
          title: t('tabs.metrics'),
          tabBarIcon: icon('metrics', colors.card),
          href: isChildMode ? null : undefined,
        }}
      />
      <Tabs.Screen
        name="hogar"
        options={{
          title: t('tabs.home_config'),
          tabBarIcon: icon('people', colors.card),
          href: isChildMode ? null : undefined,
        }}
      />
    </Tabs>
  );
}
