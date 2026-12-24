import { View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';

export type ActionErrorProps = {
  message: string;
  /** What became of the action, when the message only says why it failed. */
  detail?: string;
  /** One size up, for a sheet on a tablet. */
  isLarge?: boolean;
};

/**
 * An action the server refused, or that never reached it.
 *
 * Marked by the icon and the alert role. Not `danger`: that token means
 * destruction, and a refused upgrade destroys nothing.
 */
export function ActionError({ message, detail, isLarge = false }: ActionErrorProps) {
  const theme = useTheme();
  const variant = isLarge ? 'heading' : 'label';
  const textStyle = { fontWeight: theme.typography.label.weight };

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
        size={theme.spacing[isLarge ? '2xl' : 'xl']}
        color={theme.color.warning}
      />
      <View style={{ flex: 1 }}>
        <Text variant={variant} style={textStyle}>{message}</Text>
        {detail && <Text variant={variant} style={textStyle}>{detail}</Text>}
      </View>
    </View>
  );
}
