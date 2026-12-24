import { View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';

export type ActionErrorProps = {
  message: string;
  /** What became of the action, when the message only says why it failed. */
  detail?: string;
};

/**
 * An action the server refused, or that never reached it.
 *
 * Marked by the icon and the alert role. Not `danger`: that token means
 * destruction, and a refused upgrade destroys nothing.
 */
export function ActionError({ message, detail }: ActionErrorProps) {
  const theme = useTheme();

  return (
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLabel={detail ? `${message} ${detail}` : message}
      style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}
    >
      <MaterialCommunityIcons
        aria-hidden
        name="alert"
        size={theme.spacing.xl}
        color={theme.color.warning}
      />
      <View style={{ flex: 1 }}>
        <Text variant="label">{message}</Text>
        {detail && <Text variant="label">{detail}</Text>}
      </View>
    </View>
  );
}
