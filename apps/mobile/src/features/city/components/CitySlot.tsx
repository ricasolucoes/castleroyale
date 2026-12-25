import { useState } from 'react';
import { Image, Pressable, useWindowDimensions, View } from 'react-native';
import type { CitySlot as CitySlotData } from '@castleroyale/contracts';

import { getBuildingAsset } from '@/features/city/buildingAssets';
import { measureCaption, MIN_NAME_SIZE, type Caption } from '@/features/city/rendering/caption';
import { LOT, LOT_FLATTENING } from '@/features/city/rendering/grid';
import { selectionFeedback } from '@/shared/feedback/haptics';
import { Text } from '@/shared/components/Text';
import { useIsDeviceOffline } from '@/shared/utils/useIsDeviceOffline';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme, type AppTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';
import { PlotTimer } from './PlotTimer';
import { UpgradeArrow } from './UpgradeArrow';

/** Padding of the plates, and the width of each stroke of a selected plot. */
function plotEdge(theme: AppTheme): number {
  return theme.spacing.xs / 2;
}

/** Widest plate on a plot: two neighbours always leave ground between them. */
function plateWidth(theme: AppTheme, size: number): number {
  return size - theme.spacing.xs;
}

type Building = NonNullable<CitySlotData['building']>;
type CaptionOptions = { isBuilding: boolean; isShort: boolean };

/**
 * The one measure of a plate: the scene reserves the row by it and the plot draws
 * it. A short name (`building_captions.*`) is only for a scene with no room for
 * two lines, or for a name that would leave three with its countdown.
 */
export function usePlotCaption(size: number) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const isTablet = useIsTablet();
  const name = theme.typography[isTablet ? 'body' : 'caption'];
  const timer = theme.typography[isTablet ? 'heading' : 'numeric'];
  const scaled = ({ size: fontSize, lineHeight }: { size: number; lineHeight: number }) => ({
    size: fontSize * fontScale,
    lineHeight: lineHeight * fontScale,
  });
  const metrics = {
    width: plateWidth(theme, size) - theme.spacing.xs * 2,
    gap: theme.spacing.sm,
    padding: plotEdge(theme) * 2,
    text: scaled(name),
    timer: scaled(timer),
  };

  return (building: Building, { isBuilding, isShort }: CaptionOptions): Caption => {
    const measure = (label: string) =>
      measureCaption(`${building.level} ${label}`, isBuilding ? '00:00:00' : null, metrics);
    const full = measure(t(building.name_key));
    if (!full.text.includes('\n') || !(isShort || isBuilding)) return full;
    // `t` echoes a missing key.
    const shortKey = `building_captions.${building.code}`;
    const shortName = t(shortKey);
    return shortName === shortKey ? full : measure(shortName);
  };
}

export type CitySlotTileProps = {
  slot: CitySlotData;
  /** Width of the plot. */
  size: number;
  /** Height of the plot. Room for the picture and the whole name when not given. */
  height?: number;
  /** Side of the square picture. As wide as the plot when not given. */
  picture?: number;
  /** The scene has no room for names on two lines. */
  usesShortName?: boolean;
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
  height: givenHeight,
  picture = size,
  usesShortName = false,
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
  const captionFor = usePlotCaption(size);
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
  // rendered level fall back to the category glyph on an empty lot rather than to
  // nothing — the catalogue grows faster than the art does.
  const artwork = building === null ? null : getBuildingAsset(building.code, building.level);
  const caption =
    building === null ? null : captionFor(building, { isBuilding, isShort: usesShortName });

  const lotHeight = picture * LOT.base;
  const height = givenHeight ?? lotHeight + (caption?.height ?? 0);

  const isLight = theme.name === 'light';
  const edge = plotEdge(theme);
  const selectedColor = isLight ? theme.color.accent.bronze : theme.color.accent.gold;
  const strokeColor = isLight ? theme.color.surface.raised : theme.color.hud.panel;
  const ink = isSelected ? theme.color.text.inverse : theme.color.text.primary;
  const spareTouch = (side: number) => Math.max(0, (theme.minTouchTarget - side) / 2);

  // The ground is the same mid-brown art in both themes, and no accent stands off
  // all of it. The kerb of a selected lot gets two strokes: the outer one against
  // the ground, the accent against the outer one and the lot. A square on its
  // corner, flattened as the camera flattens the lot, and under the picture: the
  // building covers what is behind it.
  const lozenge = (reach: number, color: string) => {
    const side = (picture * LOT.halfWidth + reach) * Math.SQRT2;
    return (
      <View
        testID="city-slot-selection"
        style={{
          position: 'absolute',
          left: (size - side) / 2,
          top: picture * LOT.middle - side / 2,
          width: side,
          height: side,
          backgroundColor: color,
          transform: [{ scaleY: LOT_FLATTENING }, { rotate: '45deg' }],
        }}
      />
    );
  };

  // The arrow is no taller on a phone than the digits of a timer: the whole plot is
  // the target, so the plate only has to be read.
  const arrowSize = isTablet ? theme.spacing['2xl'] : theme.typography.numeric.lineHeight;

  // Three digits of hours or the player's enlargement can leave the timer wider
  // than the plot. Only then it shrinks.
  const widestPlate = plateWidth(theme, size);
  const timerRoom = widestPlate - theme.spacing.xs * 2;
  const timerScale = timerWidth > timerRoom ? timerRoom / timerWidth : 1;
  const showsTimer = isBuilding && constructionFinishTimestamp !== null;
  const isInline = caption?.isInline ?? false;
  // The measure of a name errs on the wide side by a point or two, which is air on the
  // screen: the widest names get their box from the padding, or they could wrap in it.
  const captionWidth = caption?.width ?? 0;
  const isWide = captionWidth + theme.spacing.xs * 2 > widestPlate;
  const captionPadding = isWide ? (widestPlate - captionWidth) / 2 : theme.spacing.xs;

  const plateColor = isSelected ? selectedColor : theme.color.hud.panel;
  const nameVariant = isTablet ? 'body' : 'caption';
  const nameSize = theme.typography[nameVariant].size * (caption?.scale ?? 1);
  const level = building !== null && (
    <Text
      testID="city-slot-level"
      variant={nameVariant}
      color={ink}
      style={{ fontSize: nameSize, fontWeight: theme.typography.numeric.weight }}
    >
      {String(building.level)}
    </Text>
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
      style={{ width: size, height }}
    >
      {({ pressed }) => (
        <View style={{ flex: 1, opacity: pressed ? 0.75 : 1 }}>
          {isSelected && (
            <>
              {lozenge(edge * 4, strokeColor)}
              {lozenge(edge * 2.5, selectedColor)}
            </>
          )}

          {/* Nothing on an empty lot, not even a plus sign: building there is not
              available yet. */}
          <Image
            testID="city-slot-art"
            accessibilityLabel={
              building !== null && artwork !== null
                ? t('city.building_image_accessibility', { building: t(building.name_key) })
                : undefined
            }
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            source={artwork ?? require('../../../../assets/city/lot_empty.png')}
            style={{
              position: 'absolute',
              top: 0,
              left: (size - picture) / 2,
              width: picture,
              height: picture,
            }}
            resizeMode="contain"
          />

          {building !== null && artwork === null && (
            <View
              style={{
                position: 'absolute',
                top: picture * LOT.middle - theme.spacing.lg,
                left: size / 2 - theme.spacing.lg,
                padding: theme.spacing.xs,
                borderRadius: theme.radius.sm,
                backgroundColor: theme.color.hud.panel,
              }}
            >
              <Image
                source={
                  building.category === 'core'
                    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
                      require('../../../../assets/city/slot_category_core.png')
                    : // eslint-disable-next-line @typescript-eslint/no-require-imports
                      require('../../../../assets/city/slot_category_economy.png')
                }
                style={{
                  width: theme.spacing.xl,
                  height: theme.spacing.xl,
                  tintColor: theme.color.text.secondary,
                }}
                resizeMode="contain"
              />
            </View>
          )}

          {/* As tall as the lot, or less when the row is lower than the lot and the
              name: then the plate climbs over the near corner. */}
          <View testID="city-slot-lot" style={{ flexBasis: lotHeight, flexShrink: 1, minHeight: 0 }}>
            {canUpgrade && !isBuilding && (
              <View
                testID="city-slot-upgrade"
                style={{
                  position: 'absolute',
                  right: theme.spacing.xs,
                  bottom: edge,
                  // An icon's own line is taller than its glyph, and would grow the plate.
                  height: arrowSize,
                  justifyContent: 'center',
                  borderRadius: theme.radius.sm,
                  backgroundColor: theme.color.hud.panel,
                }}
              >
                <UpgradeArrow size={arrowSize} />
              </View>
            )}
            {/* A tab on the plate, over the ground beside the lot's near corner. It takes
                no height from the rows, so the pictures keep their size. */}
            {caption?.isLevelApart && (
              <View
                testID="city-slot-level-tab"
                style={{
                  position: 'absolute',
                  left: (size - widestPlate) / 2,
                  bottom: 0,
                  paddingHorizontal: theme.spacing.xs,
                  borderTopLeftRadius: theme.radius.sm,
                  borderTopRightRadius: theme.radius.sm,
                  backgroundColor: plateColor,
                }}
              >
                {level}
              </View>
            )}
          </View>

          {/* Selection also fills the plate, so it reads by lightness and not by hue. */}
          {building !== null && caption !== null && (
            <View
              testID="city-slot-caption"
              style={{
                flexShrink: 0,
                flexDirection: isInline ? 'row' : 'column',
                alignItems: 'center',
                alignSelf: 'center',
                columnGap: theme.spacing.sm,
                maxWidth: widestPlate,
                minWidth:
                  isWide || caption.isLevelApart
                    ? widestPlate
                    : showsTimer && !isInline
                      ? timerWidth * timerScale + theme.spacing.xs * 2
                      : undefined,
                paddingHorizontal: captionPadding,
                paddingVertical: edge,
                borderRadius: theme.radius.sm,
                borderTopLeftRadius: caption.isLevelApart ? 0 : theme.radius.sm,
                backgroundColor: plateColor,
              }}
            >
              <Text
                testID="city-slot-name"
                variant={nameVariant}
                numberOfLines={2}
                // A net for a font wider than the measure, never the first answer.
                adjustsFontSizeToFit
                minimumFontScale={Math.min(1, MIN_NAME_SIZE / (nameSize * fontScale))}
                color={ink}
                style={{ textAlign: 'center', fontSize: nameSize }}
              >
                {caption.isLevelApart ? (
                  caption.text
                ) : (
                  <>
                    {level}
                    {caption.text.slice(String(building.level).length)}
                  </>
                )}
              </Text>

              {showsTimer && (
                // Wider than the plate, so the timer is measured on one line.
                <View style={isInline ? undefined : { alignItems: 'center', marginHorizontal: -size }}>
                  <View
                    testID="city-slot-timer"
                    onLayout={(event) => setTimerWidth(event.nativeEvent.layout.width)}
                    style={{ transform: [{ scale: timerScale }] }}
                  >
                    <PlotTimer
                      targetTimestamp={constructionFinishTimestamp}
                      isLarge={isTablet}
                      color={ink}
                    />
                  </View>
                </View>
              )}
            </View>
          )}
        </View>
      )}
    </Pressable>
  );
}
