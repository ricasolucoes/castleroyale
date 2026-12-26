import { useEffect, useState } from 'react';
import { Pressable, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { WorldMapCity, WorldTile } from '@castleroyale/contracts';

import { CastleFigure } from './CastleFigure';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { Button } from '@/shared/components/Button';
import { SheetColumns, SheetText } from '@/shared/components/SheetContent';
import { SheetHeader } from '@/shared/components/SheetHeader';
import { SheetTitle } from '@/shared/components/SheetTitle';
import { Text } from '@/shared/components/Text';
import { allianceFact, cityTitle, distanceFact } from '@/features/world/cityFacts';
import { castleMarker } from '@/features/world/rendering/castle';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type TileDetailStatus = 'ready' | 'loading' | 'stale' | 'error' | 'empty';

export type WorldTileDetailSheetProps = {
  tile: WorldTile | null;
  status: TileDetailStatus;
  open: boolean;
  /** Which place it is about. A new one takes the screen reader to the title again. */
  place?: string | null;
  isScreenReaderOn?: boolean;
  city?: WorldMapCity | null;
  /** Tag of the player's alliance, or null when there is none or it is unknown. */
  playerTag?: string | null;
  /** Steps from the player's city, or null when the city's position is unknown. */
  distance?: number | null;
  /** Reports how much of the scene the sheet covers, 0 once closed, so it can move out of the way. */
  onHeightChange?: (height: number) => void;
  onClose: () => void;
  onRetry: () => void;
  onReset: () => void;
  /** Leaves the map for the player's own city. */
  onEnterCity: () => void;
};

export function WorldTileDetailSheet({
  tile,
  status,
  open,
  place = null,
  isScreenReaderOn = false,
  city = null,
  playerTag = null,
  distance = null,
  onHeightChange,
  onClose,
  onRetry,
  onReset,
  onEnterCity,
}: WorldTileDetailSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const { width, fontScale } = useWindowDimensions();
  // Room for the longest name in two lines beside the terrain. With less of it, or larger
  // text, two columns would be taller than one.
  const isWide = isTablet && width >= theme.spacing['3xl'] * 15 * fontScale;
  const handleHeight = theme.spacing.xl;
  const [widths, setWidths] = useState({ row: 0, coordinates: 0, distance: 0 });
  const measure = (part: keyof typeof widths) => (event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    setWidths((known) => (known[part] === width ? known : { ...known, [part]: width }));
  };

  useEffect(() => {
    if (!open) onHeightChange?.(0);
  }, [open, onHeightChange]);

  if (!open) return null;

  const title = city
    ? cityTitle(city, t)
    : status === 'ready' && tile
      ? t(`world.terrain_name_${tile.terrain}`)
      : t('world.selected_tile');

  const marker = city && castleMarker(city, playerTag);
  const alliance = city && allianceFact(city, marker, t);
  const away = distanceFact(distance, t);

  const message = {
    loading: 'world.tile_loading',
    stale: 'world.tile_stale',
    empty: 'world.no_tiles',
    error: 'world.tile_error',
    ready: null,
  }[status];

  const castle = marker && (
    // The castle is narrower than its tile: this lines it up with the text below. On a tablet
    // it is as tall as the title with the alliance, and without one it adds no height to it.
    <View
      style={{
        marginLeft: -theme.spacing.xs,
        ...(isTablet && { marginVertical: -theme.spacing.sm }),
      }}
    >
      <CastleFigure
        marker={marker}
        tileSize={isTablet ? theme.spacing['3xl'] : theme.minTouchTarget}
        ground="sheet"
      />
    </View>
  );

  const terrainName = tile && t(`world.terrain_name_${tile.terrain}`);
  const effect = tile && (
    <SheetText color={theme.color.text.secondary}>
      {t(`world.terrain_desc_${tile.terrain}`)}
    </SheetText>
  );
  const isDistanceBelow =
    away !== null &&
    widths.row > 0 &&
    widths.coordinates + theme.spacing.lg + widths.distance > widths.row;
  // On a phone the terrain's name never takes a line of its own: it follows a distance that
  // had to go below the coordinates, and opens the line of its effect otherwise.
  const isNameInRow = !isTablet && city !== null && isDistanceBelow;
  const isNameInEffect = !isTablet && city !== null && !isDistanceBelow;

  const placeFacts = (
    <>
      {message && <SheetText>{t(message)}</SheetText>}
      {status === 'ready' && tile && (
        <View
          testID="tile-place"
          onLayout={measure('row')}
          style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: theme.spacing.lg }}
        >
          {city?.is_player_city && <SheetText variant="label">{t(city.name_key)}</SheetText>}
          <SheetText
            variant="label"
            color={theme.color.accent.bronze}
            onLayout={measure('coordinates')}
          >
            {t('world.coordinates', { x: tile.x, y: tile.y })}
          </SheetText>
          {away && (
            <SheetText variant="label" onLayout={measure('distance')}>
              {away}
            </SheetText>
          )}
          {isNameInRow && <SheetText variant="label">{terrainName}</SheetText>}
        </View>
      )}
    </>
  );
  const groundFacts = status === 'ready' && tile && (
    <>
      <View>
        {/* Under a city's title, the description alone reads as the city's own. */}
        {city && isTablet && <SheetText variant="label">{terrainName}</SheetText>}
        {isNameInEffect ? (
          <SheetText color={theme.color.text.secondary}>
            <SheetText variant="label">{terrainName}</SheetText>
            {'. '}
            {effect}
          </SheetText>
        ) : (
          effect
        )}
      </View>
      {city && !city.is_player_city && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.spacing.sm,
            borderTopWidth: 1,
            borderTopColor: theme.color.border.subtle,
            paddingTop: theme.spacing.sm,
          }}
        >
          <MaterialCommunityIcons
            aria-hidden
            name="information-outline"
            size={isTablet ? theme.spacing.xl : theme.spacing.lg}
            color={theme.color.text.secondary}
          />
          <SheetText color={theme.color.text.secondary} style={{ flex: 1 }}>
            {t('world.city_no_actions')}
          </SheetText>
        </View>
      )}
    </>
  );

  const canRetry = status === 'stale' || status === 'error';
  const actions = (canRetry || status === 'empty' || city?.is_player_city) && (
    <>
      {canRetry && <Button isLarge={isTablet} title={t('common.retry')} variant="secondary" onPress={onRetry} />}
      {status === 'empty' && (
        <Button isLarge={isTablet} title={t('world.reset_to_city')} variant="secondary" onPress={onReset} />
      )}
      {city?.is_player_city && (
        <Button
          isLarge={isTablet}
          title={t('world.enter_city')}
          {...(!isTablet && { style: { marginTop: theme.spacing.sm } })}
          onPress={onEnterCity}
        />
      )}
    </>
  );

  return (
    <BottomSheet
      isScreenReaderOn={isScreenReaderOn}
      subject={place}
      enablePanDownToClose
      // The library's own height, set here because the sheet covers that much more.
      handleStyle={{ height: handleHeight }}
      onClose={onClose}
    >
      <View
        onLayout={(event) => onHeightChange?.(event.nativeEvent.layout.height + handleHeight)}
        style={{
          gap: isTablet ? theme.spacing.md : theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: isTablet || actions ? theme.spacing.lg : theme.spacing.md,
        }}
      >
        {isWide ? (
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <View style={{ flex: 1 }}>
              <SheetColumns
                // Your own city has a short title, and a button to make room for.
                hasWideMain={!city?.is_player_city}
                main={
                  <View style={{ gap: theme.spacing.sm }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
                      {castle}
                      <View style={{ flex: 1 }}>
                        <SheetTitle title={title} variant="display" />
                        {alliance && (
                          <Text variant="heading" color={theme.color.text.secondary}>
                            {alliance}
                          </Text>
                        )}
                      </View>
                    </View>
                    {placeFacts}
                  </View>
                }
                side={groundFacts && <View style={{ gap: theme.spacing.sm }}>{groundFacts}</View>}
                actions={actions}
              />
            </View>
            <CloseButton onPress={onClose} />
          </View>
        ) : (
          <>
            <SheetHeader title={title} detail={alliance} figure={castle} onClose={onClose} />
            {isTablet ? (
              <SheetColumns
                hasWideMain
                main={
                  <View style={{ gap: theme.spacing.sm }}>
                    {placeFacts}
                    {groundFacts}
                  </View>
                }
                actions={actions}
              />
            ) : (
              <>
                <View style={{ gap: theme.spacing.xs }}>
                  {placeFacts}
                  {groundFacts}
                </View>
                {actions}
              </>
            )}
          </>
        )}
      </View>
    </BottomSheet>
  );
}

/** The way out that `SheetHeader` has, for a title that shares its row with a second column. */
function CloseButton({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('common.close')}
      onPress={onPress}
      style={({ pressed }) => ({
        width: theme.minTouchTarget,
        height: theme.minTouchTarget,
        alignItems: 'center',
        justifyContent: 'center',
        // The icon, not its touch area, lines up with the content's edge.
        marginRight: -theme.spacing.sm,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <MaterialCommunityIcons
        aria-hidden
        name="close"
        size={theme.spacing['2xl']}
        color={theme.color.text.secondary}
      />
    </Pressable>
  );
}
