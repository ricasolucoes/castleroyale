import type { ReactNode } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { LoadingMark } from '@/shared/components/LoadingMark';
import { SpokenAlert } from '@/shared/components/SpokenAlert';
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
  /** Of a failure: see `SpokenAlert`. */
  attempt?: number;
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
 * With an action, message and action are one centred group with a fixed gap. The
 * message is the taller part, so the action lands just below the middle, near the
 * thumb and clear of the bottom edge. The group scrolls when large text or a short
 * screen leaves it no room.
 *
 * On a screen wider than the app's reading column both ways, a tablet, icon and
 * text go up one token and the action stops at a width that still belongs to the
 * message. A phone on its side is not one: it has no height to spare.
 *
 * A problem is marked by the icon, not by a red title: `danger` does not reach
 * 4.5:1 as text on the dark theme.
 */
export function SceneMessage({ tone, title, detail, attempt = 0, action }: SceneMessageProps) {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const hasAction = action !== undefined;
  const columnWidth = theme.spacing['3xl'] * 12;
  const isTablet = Math.min(width, height) > columnWidth;
  const detailVariant = hasAction ? 'body' : 'caption';
  const tabletDetailVariant = hasAction ? 'heading' : 'label';

  const messageStyle = { alignItems: 'center', gap: theme.spacing.md } as const;
  const content = (
    <>
      {tone === 'working' && <LoadingMark color={theme.color.accent.bronze} />}
      {tone !== 'working' && (
        <MaterialCommunityIcons
          aria-hidden
          name={ICONS[tone]}
          size={theme.spacing[isTablet ? '3xl' : '2xl']}
          color={tone === 'problem' ? theme.color.danger : theme.color.text.secondary}
        />
      )}
      <Text variant={isTablet ? 'title' : 'heading'} style={{ textAlign: 'center' }}>
        {title}
      </Text>
      {detail !== undefined && (
        <Text
          variant={isTablet ? tabletDetailVariant : detailVariant}
          color={theme.color.text.secondary}
          // One size up, but still the weight of supporting text.
          style={{ textAlign: 'center', fontWeight: theme.typography[detailVariant].weight }}
        >
          {detail}
        </Text>
      )}
    </>
  );
  // Waiting and having nothing to list are no news to interrupt anyone with.
  const isAlert = tone === 'problem' || tone === 'offline';
  const message = isAlert ? (
    <SpokenAlert
      message={detail === undefined ? title : [title, detail]}
      attempt={attempt}
      style={messageStyle}
    >
      {content}
    </SpokenAlert>
  ) : (
    <View style={messageStyle}>{content}</View>
  );

  if (!hasAction) {
    return (
      <View
        testID="scene-message"
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingVertical: theme.spacing.xl,
          paddingHorizontal: theme.spacing.xl,
          backgroundColor: theme.color.bg.base,
        }}
      >
        {message}
      </View>
    );
  }

  return (
    <ScrollView
      testID="scene-message"
      // Inside a tab that already scrolls, a pull has to reach that tab's refresh.
      alwaysBounceVertical={false}
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: theme.color.bg.base }}
      contentContainerStyle={{
        flexGrow: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: theme.spacing['2xl'],
        paddingVertical: theme.spacing.xl,
        // The action lines up with the margins of the screens around it.
        paddingHorizontal: theme.spacing.lg,
      }}
    >
      {message}
      <View style={{ width: '100%', maxWidth: isTablet ? theme.spacing['3xl'] * 8 : columnWidth }}>
        {action}
      </View>
    </ScrollView>
  );
}
