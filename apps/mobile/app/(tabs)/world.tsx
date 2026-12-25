import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import type { WorldData } from '@castleroyale/contracts';

import { apiRequest } from '@/api/client';
import { MapLoading } from '@/features/world/components/MapLoading';
import { WorldArtGallery } from '@/features/world/components/WorldArtGallery';
import { WorldArtLink } from '@/features/world/components/WorldArtLink';
import { WorldMap } from '@/features/world/components/WorldMap';
import { useWorldViewport } from '@/features/world/data/useWorldViewport';
import { playerAllianceTag } from '@/features/world/rendering/castle';
import { useCameraStore } from '@/features/world/state/cameraStore';
import { WorldTileDetailSheet } from '@/features/world/components/WorldTileDetailSheet';
import { Button } from '@/shared/components/Button';
import { FailureMessage } from '@/shared/components/FailureMessage';
import { HudPanel } from '@/shared/components/HudPanel';
import { SceneMessage } from '@/shared/components/SceneMessage';
import { StaleDataNotice } from '@/shared/components/StaleDataNotice';
import { Text } from '@/shared/components/Text';
import { useIsAwaitingConnection } from '@/shared/utils/useIsAwaitingConnection';
import { useHasFailedRefresh } from '@/shared/utils/useIsOutdated';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTabQuery } from '@/shared/utils/useTabQuery';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

const WORLD_QUERY = {
  queryKey: ['game', 'world'],
  queryFn: () => apiRequest<WorldData>('/game/world', {}, { authenticated: true }),
};

/** Only a guess, for the scale of the grid drawn while waiting: the answer's own radius rules. */
const EXPECTED_RADIUS = 8;

export default function WorldScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const [showAtlas, setShowAtlas] = useState(false);
  const [sheetHeight, setSheetHeight] = useState(0);
  const selectedX = useCameraStore((state) => state.selectedX);
  const selectedY = useCameraStore((state) => state.selectedY);
  const clearSelection = useCameraStore((state) => state.clearSelection);

  const worldQuery = useTabQuery(WORLD_QUERY);

  const world = worldQuery.data;
  const playerCity = world?.cities.find((city) => city.is_player_city) ?? world?.cities[0];
  const radius = Math.max(world?.radius ?? EXPECTED_RADIUS, 4);
  const playerX = playerCity?.x ?? world?.center.x ?? 0;
  const playerY = playerCity?.y ?? world?.center.y ?? 0;
  // Held stable: the map re-records its whole picture when its bounds change.
  const mapBounds = useMemo(
    () => ({
      minX: playerX - radius,
      maxX: playerX + radius,
      minY: playerY - radius,
      maxY: playerY + radius,
    }),
    [playerX, playerY, radius],
  );

  // Called unconditionally, above the early returns: hook order must not
  // depend on the world query's phase.
  const viewportQuery = useWorldViewport(mapBounds, world?.world.id);
  const hasViewportFailed = useHasFailedRefresh(viewportQuery);
  const isViewportPaused = useIsAwaitingConnection(viewportQuery);

  const loading = (
    <MapLoading
      bounds={mapBounds}
      playerX={playerX}
      playerY={playerY}
      showsCity={playerCity?.is_player_city ?? false}
    />
  );

  if (!world) {
    if (!worldQuery.isOutdated) return loading;
    return (
      <FailureMessage
        error={worldQuery.error}
        isPaused={worldQuery.isPaused}
        onRetry={worldQuery.retry}
      />
    );
  }

  const selectedCity =
    selectedX !== null && selectedY !== null
      ? (world.cities.find((city) => city.x === selectedX && city.y === selectedY) ?? null)
      : null;
  const selectedTile =
    selectedX !== null && selectedY !== null
      ? (viewportQuery.data?.viewport.tiles.find(
          (tile) => tile.x === selectedX && tile.y === selectedY,
        ) ?? null)
      : null;

  // Chebyshev distance: the world grid is square and a march moves a tile at a
  // time, so "four tiles away" means four steps, not a diagonal in metres.
  const distanceFromCity =
    selectedX !== null && selectedY !== null
      ? Math.max(Math.abs(selectedX - playerX), Math.abs(selectedY - playerY))
      : null;

  const isSyncing = viewportQuery.isPending || viewportQuery.isRefetching;
  const isStale = viewportQuery.data?.cacheStatus === 'stale';
  // The notice above the map already says it.
  const showsStale = isStale && !worldQuery.isOutdated;
  const tiles = viewportQuery.data?.viewport.tiles;
  const hasMap = tiles !== undefined && tiles.length > 0;
  const hasSelection = hasMap && selectedX !== null && selectedY !== null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.bg.sunken }}>
      {worldQuery.isOutdated && (
        <StaleDataNotice
          error={worldQuery.error}
          isPaused={worldQuery.isPaused}
          staleMessage={t('world.sync_stale')}
          isRetrying={worldQuery.isFetching}
          onRetry={() => {
            void worldQuery.retry();
            void viewportQuery.retry();
          }}
        />
      )}
      <View style={{ flex: 1 }}>
        {/* The map is the screen. Everything else floats over it. */}
        {hasMap ? (
          <WorldMap
            tiles={tiles}
            bounds={mapBounds}
            playerX={playerX}
            playerY={playerY}
            cities={world.cities}
            selectedX={selectedX}
            selectedY={selectedY}
            coveredBottom={hasSelection ? sheetHeight : 0}
            actions={<WorldArtLink onPress={() => setShowAtlas(true)} />}
          />
        ) : !viewportQuery.data && !hasViewportFailed ? (
          loading
        ) : hasViewportFailed ? (
          <FailureMessage
            error={viewportQuery.error}
            isPaused={isViewportPaused}
            title={t('world.map_error')}
            onRetry={viewportQuery.retry}
          />
        ) : (
          <SceneMessage
            tone="empty"
            title={t('world.map_empty')}
            detail={t('world.map_empty_hint')}
            action={
              <Button
                title={t('world.refresh')}
                disabled={viewportQuery.isFetching}
                onPress={() => void viewportQuery.retry()}
              />
            }
          />
        )}

        <HudPanel corner="top-left">
          <Text variant={isTablet ? 'heading' : 'label'} numberOfLines={1}>
            {world.world.name}
          </Text>
          <Text variant={isTablet ? 'body' : 'caption'} color={theme.color.text.secondary}>
            {t('world.your_city_at', { x: playerX, y: playerY })}
          </Text>
          {hasMap && (isSyncing || showsStale) && (
            <Text
              variant={isTablet ? 'body' : 'caption'}
              color={showsStale ? theme.color.warning : theme.color.text.secondary}
            >
              {showsStale ? t('world.sync_stale') : t('world.sync_working')}
            </Text>
          )}
        </HudPanel>

        <WorldTileDetailSheet
          tile={selectedTile}
          city={selectedCity}
          playerTag={playerAllianceTag(world.cities)}
          status={
            selectedTile
              ? 'ready'
              : isSyncing
                ? 'loading'
                : viewportQuery.isError
                  ? 'error'
                  : isStale
                    ? 'stale'
                    : 'empty'
          }
          open={hasSelection}
          distance={distanceFromCity}
          onHeightChange={setSheetHeight}
          onClose={clearSelection}
          onRetry={() => void viewportQuery.retry()}
          onReset={() => {
            useCameraStore.getState().resetTo(playerX, playerY);
          }}
          onEnterCity={() => {
            clearSelection();
            router.navigate('/(tabs)/city');
          }}
        />

        <WorldArtGallery open={showAtlas} onClose={() => setShowAtlas(false)} />
      </View>
    </View>
  );
}
