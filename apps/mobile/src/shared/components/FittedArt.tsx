import { useState } from 'react';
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
  isStanding = false,
  isFeatured = false,
  testID,
  style,
}: {
  art: Artwork;
  /** On the bottom edge, for a figure with nothing under it, instead of in the middle. */
  isStanding?: boolean;
  /**
   * Almost from side to side, and no taller than its own pixels can fill: what is left
   * over is shared with the `auto` margins around it, instead of two wide empty bands.
   */
  isFeatured?: boolean;
  testID?: string;
  style?: ViewStyle;
}) {
  const theme = useTheme();
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const { left, top, right, bottom } = art.drawing;
  // Air around a drawing that has text above and below it.
  const margin = isStanding
    ? { x: 0, y: 0 }
    : { x: theme.spacing[isFeatured ? 'lg' : '3xl'], y: theme.spacing['2xl'] };
  const scale = Math.min(
    1 / PixelRatio.get(),
    (room.width - margin.x * 2) / (right - left),
    (room.height - margin.y * 2) / (bottom - top),
  );
  const drawnHeight = (bottom - top) * scale;
  const spareHeight = room.height - drawnHeight;
  const isReadable = drawnHeight >= theme.spacing['3xl'] * 2;

  return (
    <View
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
            : { marginVertical: -theme.spacing.lg / 2 },
        style,
      ]}
    >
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
