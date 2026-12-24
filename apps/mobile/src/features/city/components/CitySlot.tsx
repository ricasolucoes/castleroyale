import { Image, Pressable, useWindowDimensions, View } from 'react-native';
import type { CitySlot as CitySlotData } from '@castleroyale/contracts';

import { getBuildingAsset } from '@/features/city/buildingAssets';
import { selectionFeedback } from '@/shared/feedback/haptics';
import { Badge } from '@/shared/components/Badge';
import { Text } from '@/shared/components/Text';
import { Timer } from '@/shared/components/Timer';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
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

export type CitySlotTileProps = {
  slot: CitySlotData;
  size: number;
  isBuilding: boolean;
  /** The upgrade can be ordered now, by the same rule as the building's sheet. */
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
  const captionVariant = isTablet ? 'body' : 'caption';
  const captionType = theme.typography[captionVariant];
  const building = slot.building;

  const accessibilityLabel =
    building === null
      ? t('city.slot_accessible_empty')
      : t(canUpgrade ? 'city.slot_accessible_upgradable' : 'city.slot_accessible_occupied', {
          building: t(building.name_key),
          level: building.level,
        });

  // The generated artwork for this building at this level. Buildings without a
  // rendered level fall back to the category glyph rather than to nothing —
  // the catalogue grows faster than the art does.
  const artwork = building === null ? null : getBuildingAsset(building.code, building.level);
  const showsCaption = size >= CAPTION_MIN_TILE;

  // The ground is the same mid-brown art in both themes, and no accent stands
  // off all of it. A selected plot gets two strokes: the outer one against the
  // ground, the accent against the outer one and the card. The outer one takes
  // the place of the padding, so the plot keeps its size.
  const isLight = theme.name === 'light';
  const edge = theme.spacing.xs / 2;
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

  // Selection also fills the caption, so it reads by lightness and not by hue.
  // One line of fixed height, so the level badge above it never moves.
  const caption = building !== null && showsCaption && (
    <View
      style={{
        justifyContent: 'center',
        height: captionType.lineHeight * fontScale + edge * 2,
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

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: isSelected }}
      hitSlop={Math.max(0, (theme.minTouchTarget - size) / 2)}
      onPress={() => {
        selectionFeedback();
        onPress(slot.slot);
      }}
      style={{
        width: size,
        height: size,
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
                  style={{ width: '100%', height: '100%' }}
                  resizeMode="cover"
                />
              )}

              {isBuilding && constructionFinishTimestamp !== null && (
                <View
                  style={{
                    position: 'absolute',
                    top: edge - borderInset,
                    right: edge - borderInset,
                    paddingHorizontal: theme.spacing.xs,
                    borderRadius: theme.radius.sm,
                    backgroundColor: theme.color.hud.panel,
                  }}
                >
                  <Timer targetTimestamp={constructionFinishTimestamp} isLarge={isTablet} />
                </View>
              )}

              {/* Where the timer goes: a plot never has both. */}
              {canUpgrade && !isBuilding && (
                <View
                  testID="city-slot-upgrade"
                  style={{
                    position: 'absolute',
                    top: edge - borderInset,
                    right: edge - borderInset,
                    borderRadius: theme.radius.sm,
                    backgroundColor: theme.color.hud.panel,
                  }}
                >
                  <UpgradeArrow size={theme.spacing[isTablet ? '2xl' : showsCaption ? 'xl' : 'lg']} />
                </View>
              )}

              {/* Level, always. Stacked on the caption, not laid over it: the
                  caption used to cover the badge and give up width to it. */}
              <View
                testID="city-slot-footer"
                style={{
                  position: 'absolute',
                  left: -borderInset,
                  right: -borderInset,
                  bottom: -borderInset,
                }}
              >
                <Badge
                  variant="neutral"
                  isLarge={isTablet}
                  label={String(building.level)}
                  style={{ margin: edge, paddingVertical: 0 }}
                />
                {caption}
              </View>
            </>
          )}
        </View>
      )}
    </Pressable>
  );
}
