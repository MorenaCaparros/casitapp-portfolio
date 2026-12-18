import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Card } from '@/components/Card';
import { Loading } from '@/components/Loading';
import { MenuRow } from '@/components/MenuRow';
import { Screen } from '@/components/Screen';
import { useActiveMember } from '@/features/household/hooks';
import { balanceOf, canManage } from '@/features/household/profiles';

/** El hogar y su configuración: personas, tareas y recompensas, quién revisa a quién, invitaciones y el perfil propio. */
export default function Hogar() {
  const { t } = useTranslation();
  const router = useRouter();
  const { me, household, members, active, isChildMode, isLoading } = useActiveMember();
  if (isLoading || !me || !active) return <Loading />;

  const manager = !isChildMode && canManage(active);
  const isAdult = me.role === 'admin' || me.role === 'adult';

  return (
    <Screen>
      <Text className="text-2xl font-bold text-ink">{household?.name}</Text>

      <Card>
        <Text className="text-lg font-semibold text-ink">{t('home.members')}</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-5"
        >
          {members.map((member) => (
            <View
              key={member.id}
              accessible
              accessibilityLabel={`${member.display_name}, ${t(`roles.${member.role}`)}, ${t('home.points', { count: balanceOf(member) })}`}
              className="items-center gap-1"
            >
              <Avatar member={member} size={44} />
              <Text className="text-sm font-medium text-ink">{member.display_name}</Text>
              <Text className="text-xs text-ink-faint">
                {t('rewards.costShort', { count: balanceOf(member) })}
              </Text>
            </View>
          ))}
        </ScrollView>
      </Card>

      {manager ? (
        <Card className="gap-1">
          <Text className="mb-1 text-lg font-semibold text-ink">{t('hogar.config')}</Text>
          <MenuRow icon="✅" label={t('hogar.tasks')} onPress={() => router.push('/tasks')} />
          <MenuRow
            icon="🎁"
            label={t('hogar.rewards')}
            onPress={() => router.push('/rewards-admin')}
          />
          <MenuRow icon="🔓" label={t('hogar.rules')} onPress={() => router.push('/rules')} />
          <Text className="mb-1 mt-3 text-lg font-semibold text-ink">{t('hogar.peopleGroup')}</Text>
          <MenuRow icon="🧑‍🤝‍🧑" label={t('hogar.people')} onPress={() => router.push('/people')} />
          <MenuRow
            icon="👀"
            label={t('home.validators')}
            onPress={() => router.push('/validators')}
          />
          <MenuRow icon="✉️" label={t('home.invite')} onPress={() => router.push('/invite')} />
          <MenuRow
            icon="👶"
            label={t('home.addProfile')}
            onPress={() => router.push('/add-profile')}
          />
        </Card>
      ) : null}

      <Card className="gap-1">
        <Text className="mb-1 text-lg font-semibold text-ink">{t('hogar.mine')}</Text>
        <MenuRow
          icon="🔁"
          label={t('home.switchProfile')}
          onPress={() => router.push('/profiles')}
        />
        {isAdult ? (
          <MenuRow icon="🔐" label={t('home.setPin')} onPress={() => router.push('/pin')} />
        ) : null}
        <MenuRow icon="⚙️" label={t('home.settings')} onPress={() => router.push('/settings')} />
      </Card>
    </Screen>
  );
}
