import { Pressable, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { WorldTile } from '@castleroyale/contracts';

import { BottomSheet } from '@/shared/components/BottomSheet';
import { Button } from '@/shared/components/Button';
import { Text } from '@/shared/components/Text';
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
}: WorldTileDetailSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  if (!open) return null;

  const title = city
    ? t(city.name_key)
    : status === 'ready' && tile
      ? t(`world.terrain_name_${tile.terrain}`)
      : t('world.selected_tile');

  return (
    <BottomSheet accessibilityViewIsModal enablePanDownToClose onClose={onClose}>
      <View
        onLayout={(event) => onHeightChange?.(event.nativeEvent.layout.height)}
        style={{
          gap: theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing.lg,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Text accessibilityRole="header" variant="heading" style={{ flex: 1 }}>
            {title}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={onClose}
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
              size={theme.spacing.xl}
              color={theme.color.text.secondary}
            />
          </Pressable>
        </View>
        {status === 'loading' && <Text>{t('world.tile_loading')}</Text>}
        {status === 'stale' && (
          <>
            <Text>{t('world.tile_stale')}</Text>
            <Button title={t('common.retry')} variant="secondary" onPress={onRetry} />
          </>
        )}
        {status === 'empty' && (
          <>
            <Text>{t('world.no_tiles')}</Text>
            <Button title={t('world.reset_to_city')} variant="secondary" onPress={onReset} />
          </>
        )}
        {status === 'error' && (
          <>
            <Text>{t('world.tile_error')}</Text>
            <Button title={t('common.retry')} variant="secondary" onPress={onRetry} />
          </>
        )}
        {status === 'ready' && tile && (
          <>
            {city && (
              <Text variant="label">
                {t(city.is_player_city ? 'world.your_city' : 'world.other_city')}
              </Text>
            )}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: theme.spacing.lg }}>
              <Text variant="label">{t('world.coordinates', { x: tile.x, y: tile.y })}</Text>
              {distance !== null && distance > 0 && (
                <Text variant="label">{t('world.distance_from_city', { tiles: distance })}</Text>
              )}
            </View>
            <Text color={theme.color.text.secondary}>
              {t(`world.terrain_desc_${tile.terrain}`)}
            </Text>
          </>
        )}
      </View>
    </BottomSheet>
  );
}
