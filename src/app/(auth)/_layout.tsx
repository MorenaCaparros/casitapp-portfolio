import { Stack } from 'expo-router';

import { useStackOptions } from '@/theme/useStackOptions';

export default function AuthLayout() {
  const stackOptions = useStackOptions();
  return <Stack screenOptions={{ headerShown: false, ...stackOptions }} />;
}
