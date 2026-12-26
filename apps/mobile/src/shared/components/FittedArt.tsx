import { useLayoutEffect, useRef, useState } from 'react';
import { Image, PixelRatio, View, type ImageSourcePropType, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

export type Artwork = {
  source: ImageSourcePropType;
  /** The file's own size, in pixels. */
  width: number;
  height: number;
  /** Where the drawing is inside the file, without the transparent margins. */
  drawing: { left: number; top: number; right: number; bottom: number };
};

/**
 * An illustration in whatever room the content around it leaves over, as large as
 * that room and its own pixels allow. It never asks for room: where the content
 * needs it all, the drawing shrinks, and under a readable size it goes. Between two
 * blocks of a column with the `lg` gap, it then leaves no more than that one gap.
 */
export function FittedArt({
  art,
  backdrop,
  isStanding = false,
  isFeatured = false,
  isCompact = false,
  testID,
  style,
}: {
  art: Artwork;
  /** Decorative scenery disappears with the figure when the text needs the room. */
  backdrop?: ImageSourcePropType;
  /** On the bottom edge, for a figure with nothing under it, instead of in the middle. */
  isStanding?: boolean;
  /**
   * Almost from side to side, and no taller than its own pixels can fill: what is left
   * over is shared with the `auto` margins around it, instead of two wide empty bands.
   */
  isFeatured?: boolean;
  /**
   * For a phone, or the top of a screen: from side to side with only the gap of the column
   * around it, readable from half the usual height, and never taller than the drawing is.
   */
  isCompact?: boolean;
  testID?: string;
  style?: ViewStyle;
}) {
  const theme = useTheme();
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const box = useRef<View>(null);
  // `onLayout` comes after the first frame, which would show the text without the drawing,
  // and out of its place. It still answers for a screen that changes size later.
  useLayoutEffect(() => {
    const element = box.current as unknown as Partial<HTMLElement> | null;
    const { offsetWidth: width, offsetHeight: height } = element ?? {};
    if (width === undefined || height === undefined) return;
    if (width !== room.width || height !== room.height) setRoom({ width, height });
  }, [room]);
  const { left, top, right, bottom } = art.drawing;
  // Air around a drawing that has text above and below it.
  const margin = isStanding
    ? { x: 0, y: 0 }
    : isCompact
      ? { x: 0, y: theme.spacing.lg / 2 }
      : { x: theme.spacing[isFeatured ? 'lg' : '3xl'], y: theme.spacing['2xl'] };
  // From side to side it may go a quarter past its own pixels, which the eye does not notice.
  const sharpest = (isCompact ? 1.25 : 1) / PixelRatio.get();
  const scale = Math.min(
    sharpest,
    (room.width - margin.x * 2) / (right - left),
    (room.height - margin.y * 2) / (bottom - top),
  );
  const drawnHeight = (bottom - top) * scale;
  const spareHeight = room.height - drawnHeight;
  const isReadable = drawnHeight >= theme.spacing['3xl'] * (isCompact ? 1 : 2);

  return (
    <View
      ref={box}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      testID={testID}
      onLayout={({ nativeEvent: { layout } }) =>
        setRoom({ width: layout.width, height: layout.height })
      }
      style={[
        { flexGrow: 1 },
        // A figure from side to side: the file's empty margins would widen the scroll.
        isStanding
          ? { overflow: 'hidden' }
          : isFeatured
            ? {
                marginTop: 'auto',
                marginBottom: -theme.spacing.lg / 2,
                maxHeight: (bottom - top) / PixelRatio.get() + margin.y * 2,
              }
            : {
                marginVertical: -theme.spacing.lg / 2,
                // Unknown until the width is measured, which the height never changes.
                ...(isCompact &&
                  room.width > 0 && {
                    maxHeight:
                      (bottom - top) * Math.min(sharpest, room.width / (right - left)) +
                      margin.y * 2,
                  }),
              },
        style,
      ]}
    >
      {isReadable && backdrop !== undefined && (
        <Image
          testID={testID && `${testID}-backdrop`}
          source={backdrop}
          resizeMode="cover"
          blurRadius={2}
          style={{ position: 'absolute', width: '100%', height: '100%', opacity: 0.38 }}
        />
      )}
      {isReadable && (
        <Image
          source={art.source}
          style={{
            // Out of the flow, so its size never feeds the room it is measured from.
            position: 'absolute',
            width: art.width * scale,
            height: art.height * scale,
            left: room.width / 2 - ((left + right) / 2) * scale,
            top: (isStanding ? spareHeight : spareHeight / 2) - top * scale,
          }}
        />
      )}
    </View>
  );
}
