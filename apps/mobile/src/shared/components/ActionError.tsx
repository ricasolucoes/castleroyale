import { View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { SpokenAlert } from '@/shared/components/SpokenAlert';
import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';

export type ActionErrorProps = {
  message: string;
  /** What became of the action, when the message only says why it failed. */
  detail?: string;
  /** See `SpokenAlert`. */
  attempt?: number;
  /** One size up, for a sheet on a tablet. */
  isLarge?: boolean;
};

/**
 * An action the server refused, or that never reached it.
 *
 * Marked by the icon and said aloud. Not `danger`: that token means
 * destruction, and a refused upgrade destroys nothing.
 */
export function ActionError({ message, detail, attempt = 0, isLarge = false }: ActionErrorProps) {
  const theme = useTheme();
  const variant = isLarge ? 'heading' : 'label';
  const textStyle = { fontWeight: theme.typography.label.weight };

  return (
    <SpokenAlert
      message={detail ? [message, detail] : message}
      attempt={attempt}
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
    </SpokenAlert>
  );
}
