import { useCallback, useState, useSyncExternalStore, type ComponentProps } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type ImageProps,
  type ImageStyle,
} from 'react-native';
import type { CitySlot as CitySlotData } from '@castleroyale/contracts';

import { getBuildingAsset } from '@/features/city/buildingAssets';
import { measureCaption, MIN_NAME_SIZE, type Caption } from '@/features/city/rendering/caption';
import {
  LOT,
  LOT_FLATTENING,
  type CityPlot,
  type Plate,
} from '@/features/city/rendering/grid';
import { selectionFeedback } from '@/shared/feedback/haptics';
import { Text } from '@/shared/components/Text';
import { useIsDeviceOffline } from '@/shared/utils/useIsDeviceOffline';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme, type AppTheme } from '@/theme';
import { useTranslation, type TranslateFn } from '@/i18n/useTranslation';
import { PlotTimer } from './PlotTimer';
import { UpgradeArrow } from './UpgradeArrow';

/** Padding of the plates, and the width of each stroke of a selected plot. */
function plotEdge(theme: AppTheme): number {
  return theme.spacing.xs / 2;
}

/**
 * The ground is the same art in both themes, and bronze sinks into it. In the light theme
 * the light stroke is what stands off it, around the lot and the plate alike.
 */
function selectionColors(theme: AppTheme) {
  return theme.name === 'light'
    ? { accent: theme.color.accent.bronze, stroke: theme.color.surface.raised }
    : { accent: theme.color.accent.gold, stroke: theme.color.hud.panel };
}

/** Widest plate on a plot: two neighbours always leave ground between them. */
function plateWidth(theme: AppTheme, size: number): number {
  return size - theme.spacing.xs;
}

type Building = NonNullable<CitySlotData['building']>;
type CaptionOptions = { isBuilding: boolean; isShort: boolean };
type NameVariant = 'caption' | 'body' | 'heading';

/** The arrow is no taller on a phone than the digits of a timer: it only has to be read. */
function arrowSide(theme: AppTheme, isTablet: boolean): number {
  return isTablet ? theme.spacing['2xl'] : theme.typography.numeric.lineHeight;
}

/**
 * The one measure of a plate: the scene places the rows by it and the plot draws
 * it. A short name (`building_captions.*`) is only for a scene with no room for
 * two lines, for a name that would leave three with its countdown, or for one that
 * would leave its level apart.
 *
 * On a tablet the name is as large as its countdown, unless the larger letters cost the
 * plate a line, the full name or the level: a taller plate covers the building, or takes
 * its height from every row. Then it goes back to the size below.
 */
export function usePlotCaption(size: number) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const isTablet = useIsTablet();
  const timer = theme.typography[isTablet ? 'heading' : 'numeric'];
  const scaled = ({ size: fontSize, lineHeight }: { size: number; lineHeight: number }) => ({
    size: fontSize * fontScale,
    lineHeight: lineHeight * fontScale,
  });
  const metricsOf = (variant: NameVariant) => ({
    width: plateWidth(theme, size) - theme.spacing.xs * 2,
    gap: theme.spacing.sm,
    padding: plotEdge(theme) * 2,
    text: scaled(theme.typography[variant]),
    timer: scaled(timer),
  });

  const captionIn = (
    variant: NameVariant,
    building: Building,
    { isBuilding, isShort }: CaptionOptions,
  ): Caption => {
    const metrics = metricsOf(variant);
    const measure = (label: string) =>
      measureCaption(label, building.level, isBuilding ? '00:00:00' : null, metrics);
    const full = measure(t(building.name_key));
    const isTooTall = full.text.includes('\n') && (isShort || isBuilding);
    if (!full.isLevelApart && !isTooTall) return full;
    // `t` echoes a missing key.
    const shortKey = `building_captions.${building.code}`;
    const shortName = t(shortKey);
    return shortName === shortKey ? full : measure(shortName);
  };

  const captionFor = (
    building: Building,
    options: CaptionOptions,
  ): { caption: Caption; nameVariant: NameVariant } => {
    const nameVariant = isTablet ? 'body' : 'caption';
    const caption = captionIn(nameVariant, building, options);
    if (!isTablet) return { caption, nameVariant };
    const larger = captionIn('heading', building, options);
    const isFree =
      larger.height <= caption.height &&
      larger.isLevelApart === caption.isLevelApart &&
      larger.text.replace('\n', ' ') === caption.text.replace('\n', ' ');
    return isFree ? { caption: larger, nameVariant: 'heading' } : { caption, nameVariant };
  };

  return (
    building: Building,
    options: CaptionOptions,
  ): { caption: Caption; nameVariant: NameVariant; plate: Plate } => {
    const { caption, nameVariant } = captionFor(building, options);
    const widest = plateWidth(theme, size);
    return {
      caption,
      nameVariant,
      plate: {
        width: caption.isLevelApart
          ? widest
          : Math.min(widest, caption.contentWidth + theme.spacing.xs * 2),
        height: caption.height,
        tab: caption.isLevelApart ? theme.typography[nameVariant].lineHeight * fontScale : 0,
      },
    };
  };
}

/* eslint-disable @typescript-eslint/no-require-imports */
const SCAFFOLD = {
  back: require('../../../../assets/city/scaffold_back.png'),
  front: require('../../../../assets/city/scaffold_front.png'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

export type BuildingPictureProps = Omit<ImageProps, 'resizeMode' | 'style'> & {
  /** The server has it under construction. */
  isBuilding: boolean;
  /** The picture's square, at the corner of its parent: the scaffold takes the same one. */
  style: ImageStyle;
};

/**
 * A building, inside its scaffold while there is work on it. The scaffold comes out of
 * the camera of `LOT` in two pieces, one behind the building, and fits any of them.
 */
export function BuildingPicture({ isBuilding, style, ...image }: BuildingPictureProps) {
  const scaffold = (piece: keyof typeof SCAFFOLD) =>
    isBuilding && (
      <Image
        testID={`scaffold-${piece}`}
        aria-hidden
        source={SCAFFOLD[piece]}
        resizeMode="contain"
        style={[style, styles.scaffold]}
      />
    );

  return (
    <>
      {scaffold('back')}
      <Image {...image} resizeMode="contain" style={style} />
      {scaffold('front')}
    </>
  );
}

export type CitySlotArtProps = {
  slot: CitySlotData;
  plot: CityPlot;
  isBuilding?: boolean;
  isSelected?: boolean;
  isPressed?: boolean;
};

/**
 * The picture of a plot, and the kerb of a selected one. Apart from its button: every
 * plate is over every building, also over the ones of the row in front.
 */
export function CitySlotArt({
  slot: { building },
  plot: { picture },
  isBuilding = false,
  isSelected = false,
  isPressed = false,
}: CitySlotArtProps) {
  const theme = useTheme();
  const isLight = theme.name === 'light';
  const edge = plotEdge(theme);
  const selection = selectionColors(theme);
  const side = picture.width;

  // The generated artwork for this building at this level. Buildings without a
  // rendered level fall back to the category glyph on an empty lot rather than to
  // nothing — the catalogue grows faster than the art does.
  const artwork = building === null ? null : getBuildingAsset(building.code, building.level);

  // The ground is the same art in both themes, and no accent stands off
  // all of it. The kerb of a selected lot gets two strokes: the outer one against
  // the ground, the accent against the outer one and the lot. A square on its
  // corner, flattened as the camera flattens the lot, and under the picture: the
  // building covers what is behind it.
  const lozenge = (reach: number, color: string) => {
    const length = (side * LOT.halfWidth + reach) * Math.SQRT2;
    return (
      <View
        testID="city-slot-selection"
        style={{
          position: 'absolute',
          left: (side - length) / 2,
          top: side * LOT.middle - length / 2,
          width: length,
          height: length,
          backgroundColor: color,
          transform: [{ scaleY: LOT_FLATTENING }, { rotate: '45deg' }],
        }}
      />
    );
  };

  return (
    <View
      testID="city-slot-picture"
      style={{ position: 'absolute', ...picture, opacity: isPressed ? 0.75 : 1 }}
    >
      {isSelected && (
        <>
          {lozenge(edge * 4, selection.stroke)}
          {lozenge(edge * (isLight ? 1.5 : 2.5), selection.accent)}
        </>
      )}

      {/* Nothing on an empty lot, not even a plus sign: building there is not
          available yet. */}
      <BuildingPicture
        testID="city-slot-art"
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        source={artwork ?? require('../../../../assets/city/lot_empty.png')}
        isBuilding={isBuilding}
        style={{ width: side, height: side }}
      />

      {building !== null && artwork === null && (
        <View
          testID="city-slot-glyph"
          style={{
            position: 'absolute',
            top: side * LOT.middle - theme.spacing.lg,
            left: side / 2 - theme.spacing.lg,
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
    </View>
  );
}

export type CitySlotTileProps = {
  ref?: ComponentProps<typeof Pressable>['ref'];
  slot: CitySlotData;
  plot: CityPlot;
  /** Width of a cell, which the plate never passes. */
  size: number;
  /** The scene has no room for names on two lines. */
  usesShortName?: boolean;
  isBuilding: boolean;
  /**
   * The city allows the upgrade, by the same rule as the building's sheet. Without
   * a connection the plot does not offer it.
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
  /** A finger is down on the plot, or no longer: its picture answers too. */
  onPressedChange?: (slot: string, isPressed: boolean) => void;
};

/**
 * Minutes until a deadline, rounded up, and 0 without one. It only changes by the minute,
 * so a label that carries it is not read again every second.
 */
function useMinutesLeft(targetTimestamp: number | null): number {
  const subscribe = useCallback(
    (onTick: () => void) => {
      if (targetTimestamp === null) return () => undefined;
      const interval = setInterval(() => {
        onTick();
        if (Date.now() >= targetTimestamp) clearInterval(interval);
      }, 1000);
      return () => clearInterval(interval);
    },
    [targetTimestamp],
  );
  return useSyncExternalStore(subscribe, () =>
    targetTimestamp === null ? 0 : Math.max(0, Math.ceil((targetTimestamp - Date.now()) / 60_000)),
  );
}

/** "1 hour and 30 minutes": `formatDuration` would be read as a time of day. */
function spokenDuration(totalMinutes: number, t: TranslateFn): string {
  const count = (key: string, value: number) =>
    value === 1 ? t(`common.${key}_one`) : t(`common.${key}`, { count: value });
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return count('minutes', minutes);
  if (minutes === 0) return count('hours', hours);
  return t('common.hours_and_minutes', {
    hours: count('hours', hours),
    minutes: count('minutes', minutes),
  });
}

/**
 * One plot's button: what answers to a touch, and the plate. The picture under it is
 * `CitySlotArt`.
 */

export function CitySlot({
  ref,
  slot,
  plot,
  size,
  usesShortName = false,
  isBuilding,
  canUpgrade = false,
  constructionFinishTimestamp,
  isSelected = false,
  onPress,
  onPressedChange,
}: CitySlotTileProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const isTablet = useIsTablet();
  const isOffline = useIsDeviceOffline();
  const offersUpgrade = canUpgrade && !isOffline;
  const [timerWidth, setTimerWidth] = useState(0);
  const captionFor = usePlotCaption(size);
  const building = slot.building;

  const minutesLeft = useMinutesLeft(isBuilding ? constructionFinishTimestamp : null);
  const status = isBuilding ? 'building' : offersUpgrade ? 'upgradable' : 'occupied';
  const label =
    building === null
      ? t('city.slot_accessible_empty')
      : t(`city.slot_accessible_${status}`, {
          building: t(building.name_key),
          level: building.level,
        });
  // Its time can be up before the server says so.
  const accessibilityLabel =
    building !== null && minutesLeft > 0
      ? `${label}. ${t('city.construction_finish')} ${spokenDuration(minutesLeft, t)}`
      : label;

  const measured =
    building === null
      ? null
      : captionFor(building, { isBuilding, isShort: usesShortName });
  const caption = measured?.caption ?? null;
  const hasArrow = offersUpgrade && !isBuilding;

  const edge = plotEdge(theme);
  const selection = selectionColors(theme);
  const ink = isSelected ? theme.color.text.inverse : theme.color.text.primary;
  const arrowSize = arrowSide(theme, isTablet);

  // Around all that answers to a touch: a finger outside its parent is lost on Android.
  const left = Math.min(plot.x - size / 2, ...plot.areas.map((area) => area.left));
  const top = Math.min(...plot.areas.map((area) => area.top));
  const right = Math.max(plot.x + size / 2, ...plot.areas.map((area) => area.left + area.width));
  const bottom = Math.max(
    plot.plateTop + (caption?.height ?? 0),
    ...plot.areas.map((area) => area.top + area.height),
  );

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

  const plateColor = isSelected ? selection.accent : theme.color.hud.panel;
  const tab = {
    borderTopLeftRadius: theme.radius.sm,
    borderTopRightRadius: theme.radius.sm,
    backgroundColor: plateColor,
  };
  // Drawn outside the plate, so it takes no room from the words.
  const isFramed = isSelected && theme.name === 'light';
  const frame = {
    top: -edge,
    left: -edge,
    right: -edge,
    borderWidth: edge,
    borderColor: selection.stroke,
    borderRadius: theme.radius.sm + edge,
  };
  const levelSide = plot.arrowSide === 'left' ? 'right' : 'left';
  // Back to the corner of the lot from a plate that stands aside.
  const arrowShift = (plot.plateX - plot.x) * (plot.arrowSide === 'left' ? -1 : 1);
  // An icon's own line is taller than its glyph, and would grow the plate.
  const arrowPlate = { height: arrowSize, backgroundColor: theme.color.hud.panel };
  const nameVariant = measured?.nameVariant ?? 'caption';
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
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: isSelected }}
      // Its box crosses the ones of the rows beside it: only the areas are touched.
      pointerEvents="box-none"
      onPressIn={() => onPressedChange?.(slot.slot, true)}
      onPressOut={() => onPressedChange?.(slot.slot, false)}
      onPress={() => {
        selectionFeedback();
        onPress(slot.slot);
      }}
      style={{ position: 'absolute', left, top, width: right - left, height: bottom - top }}
    >
      {({ pressed }) => (
        <>
          {plot.areas.map((area, index) => (
            <View
              key={index}
              testID="city-slot-area"
              // A view with nothing to draw is dropped on Android, and its touches with it.
              collapsable={false}
              style={{
                position: 'absolute',
                left: area.left - left,
                top: area.top - top,
                width: area.width,
                height: area.height,
              }}
            />
          ))}

          {/* Selection also fills the plate, so it reads by lightness and not by hue. */}
          {building !== null && caption !== null && (
            <View
              testID="city-slot-caption"
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: plot.plateTop - top,
                left: plot.plateX - left - size / 2,
                width: size,
                alignItems: 'center',
                opacity: pressed ? 0.75 : 1,
              }}
            >
              {/* At the corner of the lot, off its building, wherever the plate stands. */}
              {hasArrow && (
                <View
                  testID="city-slot-upgrade"
                  style={[
                    styles.tab,
                    {
                      [plot.arrowSide]: theme.spacing.xs + arrowShift,
                      marginBottom: edge,
                      borderRadius: theme.radius.sm,
                    },
                    arrowPlate,
                  ]}
                >
                  <UpgradeArrow size={arrowSize} />
                </View>
              )}
              <View
                testID="city-slot-plate"
                style={{
                  flexDirection: isInline ? 'row' : 'column',
                  alignItems: 'center',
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
                  borderTopLeftRadius: caption.isLevelApart && levelSide === 'left' ? 0 : theme.radius.sm,
                  borderTopRightRadius: caption.isLevelApart && levelSide === 'right' ? 0 : theme.radius.sm,
                  backgroundColor: plateColor,
                }}
              >
                {isFramed && (
                  <View
                    testID="city-slot-frame"
                    style={[
                      styles.frame,
                      frame,
                      { bottom: -edge },
                      caption.isLevelApart &&
                        (levelSide === 'left'
                          ? { borderTopLeftRadius: 0 }
                          : { borderTopRightRadius: 0 }),
                    ]}
                  />
                )}
                {/* Tabs on the plate, over the lot's own near corner. They take no height
                    from the rows, so the pictures keep their size. */}
                {caption.isLevelApart && (
                  <View
                    testID="city-slot-level-tab"
                    style={[styles.tab, tab, { [levelSide]: 0, paddingHorizontal: theme.spacing.xs }]}
                  >
                    {isFramed && (
                      // Open to the plate below, whose frame it interrupts.
                      <View
                        testID="city-slot-frame"
                        style={[styles.frame, frame, styles.openFrame]}
                      />
                    )}
                    {level}
                  </View>
                )}
                <Text
                  testID="city-slot-name"
                  variant={nameVariant}
                  numberOfLines={2}
                  // A net for a font wider than the measure, never the first answer.
                  adjustsFontSizeToFit
                  minimumFontScale={Math.min(1, MIN_NAME_SIZE / (nameSize * fontScale))}
                  color={ink}
                  // Larger on a tablet, never bolder: the weight is what tells the level apart.
                  style={{
                    textAlign: 'center',
                    fontSize: nameSize,
                    fontWeight: theme.typography.body.weight,
                  }}
                >
                  {caption.isLevelApart ? (
                    caption.text
                  ) : (
                    <>
                      {caption.text.slice(0, -String(building.level).length)}
                      {level}
                    </>
                  )}
                </Text>

                {showsTimer && (
                  // Wider than the plate, so the timer is measured on one line.
                  <View
                    style={isInline ? undefined : { alignItems: 'center', marginHorizontal: -size }}
                  >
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
            </View>
          )}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: { position: 'absolute' },
  openFrame: {
    bottom: 0,
    borderBottomWidth: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  scaffold: { position: 'absolute', top: 0, left: 0 },
  tab: { position: 'absolute', bottom: '100%', justifyContent: 'center' },
});
