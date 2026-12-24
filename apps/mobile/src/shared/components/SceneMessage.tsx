import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';

export type SceneMessageProps = {
  /**
   * `working` waits on something real; `problem` reports a failure; `offline` is
   * a device without a connection; `empty` is a valid answer with nothing in it.
   */
  tone: 'working' | 'problem' | 'offline' | 'empty';
  title: string;
  detail?: string;
  /** What the player can do about it: one control, or a column of them. */
  action?: ReactNode;
};

const ICONS = {
  problem: 'alert-circle-outline',
  offline: 'cloud-off-outline',
  empty: 'information-outline',
} as const;

/**
 * What a scene shows instead of itself: loading, nothing to list, or a failure
 * the player can act on.
 *
 * Deliberately full-bleed and centred on the scene's own ground colour rather
 * than a bare spinner on a default background — a screen that drops to system
 * chrome mid-session reads as a broken app, not as a game fetching something.
 *
 * The spinner runs only while something genuinely is in flight; there is no
 * synthetic progress here, because none of these waits report progress.
 *
 * With an action, the free height is shared equally above the message, between it
 * and the action, and below. That puts the action in the lower half and holds it
 * off the bottom edge by the same share, so it clears the system's own area there
 * without an inset, which the tab bar would already have taken.
 *
 * A problem is marked by the icon, not by a red title: `danger` does not reach
 * 4.5:1 as text on the dark theme.
 */
export function SceneMessage({ tone, title, detail, action }: SceneMessageProps) {
  const theme = useTheme();
  const hasAction = action !== undefined;

  return (
    <View
      accessibilityRole="alert"
      accessibilityLabel={title}
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: hasAction ? 'space-evenly' : 'center',
        gap: theme.spacing.md,
        paddingVertical: theme.spacing.xl,
        // An action lines up with the margins of the screens around it.
        paddingHorizontal: hasAction ? theme.spacing.lg : theme.spacing.xl,
        backgroundColor: theme.color.bg.base,
      }}
    >
      <View style={{ alignItems: 'center', gap: theme.spacing.md }}>
        {tone === 'working' && <ActivityIndicator color={theme.color.accent.bronze} />}
        {tone !== 'working' && (
          <MaterialCommunityIcons
            aria-hidden
            name={ICONS[tone]}
            size={theme.spacing['2xl']}
            color={tone === 'problem' ? theme.color.danger : theme.color.text.secondary}
          />
        )}
        <Text variant="heading" style={{ textAlign: 'center' }}>
          {title}
        </Text>
        {detail !== undefined && (
          <Text
            variant={hasAction ? 'body' : 'caption'}
            color={theme.color.text.secondary}
            style={{ textAlign: 'center' }}
          >
            {detail}
          </Text>
        )}
      </View>
      {hasAction && (
        <View style={{ width: '100%', maxWidth: theme.spacing['3xl'] * 12 }}>{action}</View>
      )}
    </View>
  );
}
