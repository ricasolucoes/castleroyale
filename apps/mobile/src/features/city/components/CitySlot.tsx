import { useState } from 'react';
import {
  Image,
  Pressable,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
  type ImageURISource,
} from 'react-native';
import type { CitySlot as CitySlotData } from '@castleroyale/contracts';

import { getBuildingArtBounds } from '@/features/city/buildingArtBounds';
import { getBuildingAsset } from '@/features/city/buildingAssets';
import { computePictureLift } from '@/features/city/rendering/grid';
import { selectionFeedback } from '@/shared/feedback/haptics';
import { Badge } from '@/shared/components/Badge';
import { Text } from '@/shared/components/Text';
import { Timer } from '@/shared/components/Timer';
import { useIsDeviceOffline } from '@/shared/utils/useIsDeviceOffline';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme, type AppTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';
import { UpgradeArrow } from './UpgradeArrow';

/**
 * Below this the plot is a token, not a picture: a name caption at 12pt inside
 * a tile this small leaves no room for the picture.
 * The name is still on the accessibility label at every size.
 */
const CAPTION_MIN_TILE = 76;

/**
 * Width of a name on one line, in ems, from four letter widths. Never under the
 * real width in San Francisco, the widest system font we ship on: a name that
 * passes here fits. `onTextLayout` would measure it, but not on web, and only
 * after a first frame with the wrong name.
 */
function captionEms(name: string): number {
  let ems = 0;
  for (const letter of name) {
    if (/[ijlIíÍ ]/.test(letter)) ems += 0.27;
    else if (/[frt]/.test(letter)) ems += 0.375;
    else if (/[mwMW]/.test(letter)) ems += 0.875;
    else ems += letter === letter.toLowerCase() ? 0.58 : 0.71;
  }
  return ems;
}

/** Room around the card, and the width of each stroke of a selected plot. */
export function plotEdge(theme: AppTheme): number {
  return theme.spacing.xs / 2;
}

/** Height of the name's plate on a plot this wide, 0 when it has none. */
export function useCaptionHeight(size: number): number {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const { lineHeight } = theme.typography[useIsTablet() ? 'body' : 'caption'];
  return size >= CAPTION_MIN_TILE ? lineHeight * fontScale + plotEdge(theme) * 2 : 0;
}

/** Width over height. On the web a bundled image already is its own description. */
function ratioOf(asset: ImageSourcePropType): number {
  const { width, height } =
    typeof asset === 'number' ? Image.resolveAssetSource(asset) : (asset as ImageURISource);
  return width && height ? width / height : 1;
}

export type CitySlotTileProps = {
  slot: CitySlotData;
  /** Width of the plot. */
  size: number;
  /** As tall as wide when not given. */
  height?: number;
  isBuilding: boolean;
  /**
   * The city allows the upgrade, by the same rule as the building's sheet. Without
   * a connection the plot still marks it, but no longer offers it.
   */
  canUpgrade?: boolean;
  /**
   * Skew-corrected `Construction.finishes_at`, in device epoch ms, when
   * `isBuilding` is true. `null` otherwise. Computed by the caller the same
   * way `CitySlotDetailSheet` corrects for device-clock skew — never the raw
   * server string, since the tile's `<Timer>` needs a device-clock deadline.
   */
  constructionFinishTimestamp: number | null;
  isSelected?: boolean;
  onPress: (slot: string) => void;
};

export function CitySlot({
  slot,
  size,
  height = size,
  isBuilding,
  canUpgrade = false,
  constructionFinishTimestamp,
  isSelected = false,
  onPress,
}: CitySlotTileProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const isTablet = useIsTablet();
  const isOffline = useIsDeviceOffline();
  const [timerWidth, setTimerWidth] = useState(0);
  const captionVariant = isTablet ? 'body' : 'caption';
  const captionType = theme.typography[captionVariant];
  const building = slot.building;

  const accessibilityLabel =
    building === null
      ? t('city.slot_accessible_empty')
      : t(
          canUpgrade && !isOffline
            ? 'city.slot_accessible_upgradable'
            : 'city.slot_accessible_occupied',
          { building: t(building.name_key), level: building.level },
        );

  // The generated artwork for this building at this level. Buildings without a
  // rendered level fall back to the category glyph rather than to nothing —
  // the catalogue grows faster than the art does.
  const artwork = building === null ? null : getBuildingAsset(building.code, building.level);
  const captionHeight = useCaptionHeight(size);

  // The ground is the same mid-brown art in both themes, and no accent stands
  // off all of it. A selected plot gets two strokes: the outer one against the
  // ground, the accent against the outer one and the card. The outer one takes
  // the place of the padding, so the plot keeps its size.
  const isLight = theme.name === 'light';
  const edge = plotEdge(theme);
  const selectedColor = isLight ? theme.color.accent.bronze : theme.color.accent.gold;

  // The full name whenever the plot is wide enough for it. `building_captions.*`
  // only has the names some phone is too narrow for; `t` echoes a missing key.
  let captionText = '';
  if (building !== null) {
    captionText = t(building.name_key);
    const captionWidth = size - edge * 4;
    if (captionEms(captionText) * captionType.size > captionWidth) {
      const shortKey = `building_captions.${building.code}`;
      const shortName = t(shortKey);
      if (shortName !== shortKey) captionText = shortName;
    }
  }

  // Absolute children are placed from inside the card's border. What is laid
  // over the art gives that border back, or it jumps when the plot is selected.
  const borderInset = isSelected ? edge : 0;

  // `cover` over the room above the name, but held to the top: `resizeMode` can
  // only centre, and would cut the towers and flags of a plot lower than wide.
  // What does not fit is taken from the air above the building, and only then
  // from its base, under the name. The size is the plot's own, so the art does
  // not shrink inside the strokes of a selected plot.
  const artRatio = artwork === null ? 1 : ratioOf(artwork);
  const cardWidth = size - edge * 2;
  const artRoom = height - edge * 2 - captionHeight;
  const artHeight = Math.max(artRoom, cardWidth / artRatio);
  const artWidth = artHeight * artRatio;
  const [artTop, artBase] =
    building === null ? [0, 1] : getBuildingArtBounds(building.code, building.level);
  const artLift = computePictureLift({
    artHeight,
    room: artRoom,
    top: artTop,
    base: artBase,
    margin: theme.spacing.xs,
  });

  const spareTouch = (side: number) => Math.max(0, (theme.minTouchTarget - side) / 2);

  // Selection also fills the caption, so it reads by lightness and not by hue.
  // One line of fixed height, so the arrow or the timer above it never moves.
  const caption = building !== null && captionHeight > 0 && (
    <View
      style={{
        justifyContent: 'center',
        height: captionHeight,
        paddingHorizontal: edge,
        backgroundColor: isSelected ? selectedColor : theme.color.hud.panel,
      }}
    >
      <Text
        variant={captionVariant}
        numberOfLines={1}
        // Gives back the player's enlargement when it does not fit, never the
        // token's own size.
        adjustsFontSizeToFit
        minimumFontScale={Math.min(1, 1 / fontScale)}
        color={isSelected ? theme.color.text.inverse : theme.color.text.primary}
        style={{ textAlign: 'center' }}
      >
        {captionText}
      </Text>
    </View>
  );

  // The arrow is no taller on a phone than the timer that takes its place: the
  // whole plot is the target, so the plate only has to be read.
  const arrowSize = isTablet ? theme.spacing['2xl'] : theme.typography.numeric.lineHeight;

  // An 80pt plot, three digits of hours or the player's enlargement can leave the
  // timer too wide. Only then it shrinks, to the room inside the two strokes of a
  // selected plot, so it keeps its size when the plot is selected.
  const timerRoom = size - edge * 4;
  const timerScale = timerWidth > timerRoom ? timerRoom / timerWidth : 1;

  const plate = {
    marginRight: edge,
    marginBottom: edge,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.color.hud.panel,
  };

  // The timer goes where the arrow was: a plot never has both.
  const action = (isBuilding ? constructionFinishTimestamp !== null : canUpgrade) && (
    // Wider than the plot, so the timer is measured on one line instead of wrapping.
    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginLeft: -size }}>
      {isBuilding && constructionFinishTimestamp !== null ? (
        <View
          testID="city-slot-timer"
          onLayout={(event) => setTimerWidth(event.nativeEvent.layout.width)}
          style={{
            ...plate,
            // At 80pt the digits alone take almost the whole width.
            paddingHorizontal: isTablet ? theme.spacing.xs : edge,
            transform: [{ scale: timerScale }],
            transformOrigin: 'right bottom',
          }}
        >
          <Timer targetTimestamp={constructionFinishTimestamp} isLarge={isTablet} />
        </View>
      ) : (
        <View
          testID="city-slot-upgrade"
          style={{
            ...plate,
            // An icon's own line is taller than its glyph, and would grow the plate.
            height: arrowSize,
            justifyContent: 'center',
            paddingHorizontal: edge,
          }}
        >
          <UpgradeArrow size={arrowSize} />
        </View>
      )}
    </View>
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: isSelected }}
      hitSlop={{
        left: spareTouch(size),
        right: spareTouch(size),
        top: spareTouch(height),
        bottom: spareTouch(height),
      }}
      onPress={() => {
        selectionFeedback();
        onPress(slot.slot);
      }}
      style={{
        width: size,
        height,
        alignItems: 'center',
        justifyContent: 'center',
        padding: isSelected ? 0 : edge,
        borderWidth: isSelected ? edge : 0,
        borderColor: isLight ? theme.color.surface.raised : theme.color.hud.panel,
        borderRadius: theme.radius.md + edge,
      }}
    >
      {({ pressed }) => (
        <View
          style={{
            flex: 1,
            alignSelf: 'stretch',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: theme.radius.md,
            overflow: 'hidden',
            // An empty plot is surveyed ground: a dashed outline over the
            // terrain. An occupied one is a plinth the building stands on.
            // Neither is an opaque card any more — the generated ground the
            // scene draws underneath used to be completely hidden by these.
            borderWidth: isSelected ? edge : building === null ? 1 : 0,
            borderStyle: building === null && !isSelected ? 'dashed' : 'solid',
            borderColor: isSelected
              ? selectedColor
              : isLight
                ? theme.color.surface.raised
                : theme.color.text.primary,
            backgroundColor: building === null ? 'transparent' : theme.color.bg.sunken,
            opacity: pressed ? 0.75 : 1,
          }}
        >
          {/* Nothing on an empty plot, not even a plus sign: building there is
              not available yet. */}
          {building !== null && (
            <>
              {artwork === null ? (
                <Image
                  source={
                    building.category === 'core'
                      // eslint-disable-next-line @typescript-eslint/no-require-imports
                      ? require('../../../../assets/city/slot_category_core.png')
                      // eslint-disable-next-line @typescript-eslint/no-require-imports
                      : require('../../../../assets/city/slot_category_economy.png')
                  }
                  style={{
                    width: theme.spacing.xl,
                    height: theme.spacing.xl,
                    tintColor: theme.color.text.secondary,
                  }}
                  resizeMode="contain"
                />
              ) : (
                <Image
                  accessibilityLabel={t('city.building_image_accessibility', {
                    building: t(building.name_key),
                  })}
                  source={artwork}
                  style={{
                    position: 'absolute',
                    top: -artLift - borderInset,
                    left: (cardWidth - artWidth) / 2 - borderInset,
                    width: artWidth,
                    height: artHeight,
                  }}
                  resizeMode="cover"
                />
              )}

              {/* Level, always. Across from the arrow and the timer, so they never meet. */}
              <View
                testID="city-slot-level"
                style={{
                  position: 'absolute',
                  top: edge - borderInset,
                  left: edge - borderInset,
                }}
              >
                <Badge
                  variant="neutral"
                  isLarge={isTablet}
                  label={String(building.level)}
                  style={{ paddingVertical: 0 }}
                />
              </View>

              {/* Stacked on the caption, not laid over it, or it would cover the name. */}
              <View
                testID="city-slot-footer"
                style={{
                  position: 'absolute',
                  left: -borderInset,
                  right: -borderInset,
                  bottom: -borderInset,
                }}
              >
                {action}
                {caption}
              </View>
            </>
          )}
        </View>
      )}
    </Pressable>
  );
}
