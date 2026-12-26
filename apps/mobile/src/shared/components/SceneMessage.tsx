import type { ReactNode } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { FittedArt, type Artwork } from '@/shared/components/FittedArt';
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
  /** The place the scene is about, over the message. */
  art?: Artwork;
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
 * Illustration, message and action are one centred group with fixed gaps. The
 * action comes last, so it lands below the middle, near the thumb and clear of the
 * bottom edge. On a short screen or with large text the illustration gives up its
 * room first, until it goes; only then does the group scroll.
 *
 * On a screen wider than the app's reading column both ways, a tablet, icon and
 * text go up one token and the action stops at a width that still belongs to the
 * message. A phone on its side is not one: it has no height to spare.
 *
 * A problem is marked by the icon, not by a red title: `danger` does not reach
 * 4.5:1 as text on the dark theme.
 */
export function SceneMessage({ tone, title, detail, attempt = 0, art, action }: SceneMessageProps) {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const hasAction = action !== undefined;
  const columnWidth = theme.spacing['3xl'] * 12;
  const isTablet = Math.min(width, height) > columnWidth;
  const iconSize = theme.spacing[isTablet ? '3xl' : '2xl'];

  const messageStyle = { alignItems: 'center', gap: theme.spacing.md } as const;
  const content = (
    <>
      {tone === 'working' && (
        <LoadingMark
          color={theme.color.accent.bronze}
          // On a tablet, as tall as the icon a failure puts in its place.
          {...(isTablet && { size: iconSize })}
        />
      )}
      {tone !== 'working' && (
        <MaterialCommunityIcons
          aria-hidden
          name={ICONS[tone]}
          size={iconSize}
          color={tone === 'problem' ? theme.color.danger : theme.color.text.secondary}
        />
      )}
      <Text variant={isTablet ? 'title' : 'heading'} style={{ textAlign: 'center' }}>
        {title}
      </Text>
      {detail !== undefined && (
        <Text
          variant={isTablet ? 'heading' : 'body'}
          color={theme.color.text.secondary}
          // One size up, but still the weight of supporting text.
          style={{ textAlign: 'center', fontWeight: theme.typography.body.weight }}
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
        gap: theme.spacing.lg,
        paddingVertical: theme.spacing.xl,
        // The action lines up with the margins of the screens around it.
        paddingHorizontal: theme.spacing.lg,
      }}
    >
      {art && (
        <FittedArt
          testID="scene-art"
          art={art}
          isCompact
          style={{
            alignSelf: 'stretch',
            // A building throws its shadow to the right, past the drawing: the edge must not cut it.
            marginHorizontal: theme.spacing[isTablet ? '3xl' : 'lg'],
          }}
        />
      )}
      {message}
      {hasAction && (
        <View
          style={{
            width: '100%',
            maxWidth: isTablet ? theme.spacing['3xl'] * 8 : columnWidth,
            marginTop: theme.spacing.lg,
          }}
        >
          {action}
        </View>
      )}
    </ScrollView>
  );
}
