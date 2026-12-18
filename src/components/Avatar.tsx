import { Text, View } from 'react-native';

import { colorFor, initialOf } from '@/features/household/profiles';
import type { Member } from '@/features/household/api';

type Props = { member: Pick<Member, 'id' | 'color' | 'display_name'>; size?: number };

export function Avatar({ member, size = 48 }: Props) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colorFor(member),
      }}
      className="items-center justify-center"
    >
      <Text style={{ fontSize: size * 0.45 }} className="font-bold text-on-brand">
        {initialOf(member.display_name)}
      </Text>
    </View>
  );
}
