import { useEffect } from 'react';
import { View } from 'react-native';
import type { WorldMapCity, WorldTile } from '@castleroyale/contracts';

import { CastleFigure } from './CastleFigure';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { Button } from '@/shared/components/Button';
import { SheetColumns, SheetContent, SheetText } from '@/shared/components/SheetContent';
import { SheetHeader } from '@/shared/components/SheetHeader';
import { castleMarker, type CastleMarker } from '@/features/world/rendering/castle';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation, type TranslateFn } from '@/i18n/useTranslation';

export type TileDetailStatus = 'ready' | 'loading' | 'stale' | 'error' | 'empty';

export type WorldTileDetailSheetProps = {
  tile: WorldTile | null;
  status: TileDetailStatus;
  open: boolean;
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

/**
 * The alliance of the city's owner, or null when there is nothing to say: a server that
 * does not send the field has not said the owner has none.
 */
function allianceFact(
  city: WorldMapCity,
  marker: CastleMarker | null,
  t: TranslateFn,
): string | null {
  if (city.alliance_tag) {
    return t(marker === 'ally' ? 'world.your_alliance' : 'world.city_alliance', {
      tag: city.alliance_tag,
    });
  }
  const isKnownToHaveNone =
    !city.is_player_city && Boolean(city.player_name) && city.alliance_tag === null;
  return isKnownToHaveNone ? t('world.city_no_alliance') : null;
}

export function WorldTileDetailSheet({
  tile,
  status,
  open,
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
  const handleHeight = theme.spacing.xl;

  useEffect(() => {
    if (!open) onHeightChange?.(0);
  }, [open, onHeightChange]);

  if (!open) return null;

  // Whose city it is, not its name: the server gives every city the same one.
  const title = city
    ? city.is_player_city
      ? t('world.your_city')
      : city.player_name
        ? t('world.city_of', { player: city.player_name })
        : t('world.other_city')
    : status === 'ready' && tile
      ? t(`world.terrain_name_${tile.terrain}`)
      : t('world.selected_tile');

  const marker = city && castleMarker(city, playerTag);
  const alliance = city && allianceFact(city, marker, t);

  const message = {
    loading: 'world.tile_loading',
    stale: 'world.tile_stale',
    empty: 'world.no_tiles',
    error: 'world.tile_error',
    ready: null,
  }[status];

  const castle = marker && (
    <CastleFigure
      marker={marker}
      tileSize={isTablet ? theme.spacing['3xl'] : theme.minTouchTarget}
      ground="sheet"
    />
  );

  const facts = (
    <>
      {message && <SheetText>{t(message)}</SheetText>}
      {status === 'ready' && tile && (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: theme.spacing.lg }}>
            {city?.is_player_city && <SheetText variant="label">{t(city.name_key)}</SheetText>}
            <SheetText variant="label">
              {t('world.coordinates', { x: tile.x, y: tile.y })}
            </SheetText>
            {distance !== null && distance > 0 && (
              <SheetText variant="label">
                {distance === 1
                  ? t('world.distance_from_city_one')
                  : t('world.distance_from_city', { tiles: distance })}
              </SheetText>
            )}
          </View>
          <View>
            {/* Under a city's title, the description alone reads as the city's own. */}
            {city && (
              <SheetText variant="label">{t(`world.terrain_name_${tile.terrain}`)}</SheetText>
            )}
            <SheetText color={theme.color.text.secondary}>
              {t(`world.terrain_desc_${tile.terrain}`)}
            </SheetText>
          </View>
        </>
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
      accessibilityViewIsModal
      enablePanDownToClose
      // The library's own height, set here because the sheet covers that much more.
      handleStyle={{ height: handleHeight }}
      onClose={onClose}
    >
      <View
        onLayout={(event) => onHeightChange?.(event.nativeEvent.layout.height + handleHeight)}
        style={
          !isTablet && {
            gap: theme.spacing.sm,
            paddingHorizontal: theme.spacing.lg,
            paddingBottom: theme.spacing.lg,
          }
        }
      >
        {isTablet ? (
          // The castle stands beside the facts, so the title starts where every sheet's does.
          <SheetContent title={title} detail={alliance} onClose={onClose}>
            <SheetColumns
              hasWideMain
              main={
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}
                >
                  {castle}
                  <View style={{ flex: 1, gap: theme.spacing.sm }}>{facts}</View>
                </View>
              }
              actions={actions}
            />
          </SheetContent>
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
              {castle && (
                // The castle is narrower than its tile: this lines it up with the text below.
                <View style={{ marginLeft: -theme.spacing.xs }}>{castle}</View>
              )}
              <View style={{ flex: 1 }}>
                <SheetHeader title={title} detail={alliance} onClose={onClose} />
              </View>
            </View>
            {facts}
            {actions}
          </>
        )}
      </View>
    </BottomSheet>
  );
}
