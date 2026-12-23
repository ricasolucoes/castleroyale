import { View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';

/**
 * An action the server refused, or that never reached it.
 *
 * Marked by the icon and the alert role. Not `danger`: that token means
 * destruction, and a refused upgrade destroys nothing.
 */
export function ActionError({ message }: { message: string }) {
  const theme = useTheme();

  return (
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLabel={message}
      style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}
    >
      <MaterialCommunityIcons
        aria-hidden
        name="alert"
        size={theme.spacing.xl}
        color={theme.color.warning}
      />
      <Text variant="label" style={{ flex: 1 }}>
        {message}
      </Text>
    </View>
  );
}
