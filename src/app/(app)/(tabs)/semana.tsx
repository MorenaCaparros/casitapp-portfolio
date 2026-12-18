import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Segmented } from '@/components/Segmented';
import { Loading } from '@/components/Loading';
import { Screen } from '@/components/Screen';
import { useActiveMember } from '@/features/household/hooks';
import { canManage } from '@/features/household/profiles';
import { OtherTasks } from '@/features/week/OtherTasks';
import { WeekSection } from '@/features/week/WeekSection';

const MINE = 'mine';

export default function Tasks() {
  const { t } = useTranslation();
  const router = useRouter();
  const { me, household, members, active, isChildMode, isLoading } = useActiveMember();
  const [view, setView] = useState<string>(MINE);
  if (isLoading || !me || !active || !household) return <Loading />;

  // Los demás integrantes (no se ven los de un perfil de niño en el celular de un adulto: solo lo propio).
  const others = isChildMode ? [] : members.filter((m) => m.id !== active.id);
  const other = others.find((m) => m.id === view);

  return (
    <Screen>
      {others.length > 0 ? (
        <Segmented
          value={other ? view : MINE}
          onChange={setView}
          options={[
            { value: MINE, label: t('tasksTab.mine') },
            ...others.map((m) => ({
              value: m.id,
              label: t('tasksTab.of', { name: m.display_name }),
            })),
          ]}
        />
      ) : null}
      {other ? (
        <OtherTasks householdId={household.id} myMemberId={me.id} member={other} />
      ) : (
        <WeekSection
          household={household}
          memberId={active.id}
          memberName={active.display_name}
          canGenerate={!isChildMode && canManage(active)}
          isSelf={!isChildMode}
          canAct={active.role !== 'teen' || active.user_id !== null}
          onSwap={(id) => router.push({ pathname: '/swap', params: { id } })}
          accountMemberId={me.id}
        />
      )}
    </Screen>
  );
}
