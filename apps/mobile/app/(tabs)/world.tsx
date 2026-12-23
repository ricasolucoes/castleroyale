import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { WorldData } from '@castleroyale/contracts';

import { ApiError, apiRequest } from '@/api/client';
import { WorldArtGallery } from '@/features/world/components/WorldArtGallery';
import { WorldMap } from '@/features/world/components/WorldMap';
import { useWorldViewport } from '@/features/world/data/useWorldViewport';
import { useCameraStore } from '@/features/world/state/cameraStore';
import { WorldTileDetailSheet } from '@/features/world/components/WorldTileDetailSheet';
import { Button } from '@/shared/components/Button';
import { HudPanel } from '@/shared/components/HudPanel';
import { SceneMessage } from '@/shared/components/SceneMessage';
import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

function errorKey(error: unknown): string {
  return error instanceof ApiError ? `errors.${error.code}` : 'errors.network';
}

export default function WorldScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const [showAtlas, setShowAtlas] = useState(false);
  const [sheetHeight, setSheetHeight] = useState(0);
  const selectedX = useCameraStore((state) => state.selectedX);
  const selectedY = useCameraStore((state) => state.selectedY);
  const clearSelection = useCameraStore((state) => state.clearSelection);

  const worldQuery = useQuery({
    queryKey: ['game', 'world'],
    queryFn: () => apiRequest<WorldData>('/game/world', {}, { authenticated: true }),
  });

  const world = worldQuery.data;
  const playerCity = world?.cities.find((city) => city.is_player_city) ?? world?.cities[0];
  const radius = Math.max(world?.radius ?? 4, 4);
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

  if (worldQuery.isPending) {
    return <SceneMessage tone="working" title={t('world.loading')} />;
  }

  if (worldQuery.error || !world) {
    return (
      <SceneMessage
        tone="problem"
        title={t(errorKey(worldQuery.error))}
        action={
          <Button
            title={t('common.retry')}
            variant="secondary"
            onPress={() => void worldQuery.refetch()}
          />
        }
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
  const tiles = viewportQuery.data?.viewport.tiles;
  const hasMap = tiles !== undefined && tiles.length > 0;
  const hasSelection = hasMap && selectedX !== null && selectedY !== null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.bg.sunken }}>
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
          actions={
            <Button
              title={t('world.art_open')}
              variant="secondary"
              onPress={() => setShowAtlas(true)}
            />
          }
        />
      ) : viewportQuery.isPending ? (
        <SceneMessage tone="working" title={t('world.loading')} />
      ) : viewportQuery.isError ? (
        <SceneMessage
          tone="problem"
          title={t('world.map_error')}
          detail={t(errorKey(viewportQuery.error))}
          action={
            <Button
              title={t('common.retry')}
              variant="secondary"
              onPress={() => void viewportQuery.refetch()}
            />
          }
        />
      ) : (
        <SceneMessage
          tone="empty"
          title={t('world.map_empty')}
          detail={t('world.map_empty_hint')}
          action={
            <Button
              title={t('world.refresh')}
              variant="secondary"
              disabled={viewportQuery.isFetching}
              onPress={() => void viewportQuery.refetch()}
            />
          }
        />
      )}

      <HudPanel corner="top-left">
        <Text variant="label" numberOfLines={1}>
          {world.world.name}
        </Text>
        <Text variant="caption" color={theme.color.text.secondary}>
          {t('world.your_city_at', { x: playerX, y: playerY })}
        </Text>
        {hasMap && (isSyncing || isStale) && (
          <Text
            variant="caption"
            color={isStale ? theme.color.warning : theme.color.text.secondary}
          >
            {isStale ? t('world.sync_stale') : t('world.sync_working')}
          </Text>
        )}
      </HudPanel>

      <WorldTileDetailSheet
        tile={selectedTile}
        city={selectedCity}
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
        onRetry={() => void viewportQuery.refetch()}
        onReset={() => {
          useCameraStore.getState().resetTo(playerX, playerY);
        }}
      />

      <WorldArtGallery open={showAtlas} onClose={() => setShowAtlas(false)} />
    </View>
  );
}
