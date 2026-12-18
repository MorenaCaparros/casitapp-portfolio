import { Text } from 'react-native';

export function ErrorText({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <Text
      accessibilityRole="alert"
      className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger-ink"
    >
      {message}
    </Text>
  );
}
