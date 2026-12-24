import { View } from 'react-native';
import type { WorldTile } from '@castleroyale/contracts';

import { CastleFigure } from './CastleFigure';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { Button } from '@/shared/components/Button';
import { SheetColumns, SheetContent, SheetText } from '@/shared/components/SheetContent';
import { SheetHeader } from '@/shared/components/SheetHeader';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type TileDetailStatus = 'ready' | 'loading' | 'stale' | 'error' | 'empty';

export type WorldTileDetailSheetProps = {
  tile: WorldTile | null;
  status: TileDetailStatus;
  open: boolean;
  city?: { id: string; name_key: string; x: number; y: number; is_player_city: boolean } | null;
  /** Steps from the player's city, or null when the city's position is unknown. */
  distance?: number | null;
  /** Reports how much of the scene the content covers, so it can move out of the way. */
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
  city = null,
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

  if (!open) return null;

  // Whose city it is, not its name: the server gives every city the same one.
  const title = city
    ? t(city.is_player_city ? 'world.your_city' : 'world.other_city')
    : status === 'ready' && tile
      ? t(`world.terrain_name_${tile.terrain}`)
      : t('world.selected_tile');

  const message = {
    loading: 'world.tile_loading',
    stale: 'world.tile_stale',
    empty: 'world.no_tiles',
    error: 'world.tile_error',
    ready: null,
  }[status];

  const castle = city && (
    <CastleFigure
      marker={city.is_player_city ? 'player' : 'city'}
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
    <BottomSheet accessibilityViewIsModal enablePanDownToClose onClose={onClose}>
      <View
        onLayout={(event) => onHeightChange?.(event.nativeEvent.layout.height)}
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
          <SheetContent title={title} onClose={onClose}>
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
                <SheetHeader title={title} onClose={onClose} />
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
