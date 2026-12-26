import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import type { WorldData } from '@castleroyale/contracts';

import { apiRequest } from '@/api/client';
import { tilesBetween } from '@/features/world/cityFacts';
import { CityList, placeKey } from '@/features/world/components/CityList';
import { MapLoading } from '@/features/world/components/MapLoading';
import { WorldArtGallery } from '@/features/world/components/WorldArtGallery';
import { WorldArtLink } from '@/features/world/components/WorldArtLink';
import { WorldBand } from '@/features/world/components/WorldBand';
import { WorldMap } from '@/features/world/components/WorldMap';
import { useWorldViewport } from '@/features/world/data/useWorldViewport';
import { playerAllianceTag } from '@/features/world/rendering/castle';
import { useCameraStore } from '@/features/world/state/cameraStore';
import { WorldTileDetailSheet } from '@/features/world/components/WorldTileDetailSheet';
import { BehindSheet } from '@/shared/components/BehindSheet';
import { REALM_ART } from '@/shared/components/buildingArt';
import { Button } from '@/shared/components/Button';
import { FailureMessage } from '@/shared/components/FailureMessage';
import { SceneMessage } from '@/shared/components/SceneMessage';
import { StaleDataNotice } from '@/shared/components/StaleDataNotice';
import { useFocusReturn } from '@/shared/utils/useFocusReturn';
import { useIsAwaitingConnection } from '@/shared/utils/useIsAwaitingConnection';
import { useHasFailedRefresh } from '@/shared/utils/useIsOutdated';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useScreenReader } from '@/shared/utils/useScreenReader';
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
  const selectCoordinate = useCameraStore((state) => state.selectCoordinate);
  const isScreenReaderOn = useScreenReader();

  const selectedPlace =
    selectedX !== null && selectedY !== null ? placeKey(selectedX, selectedY) : null;
  const cityRows = useRef(new Map<string, View>());
  /** The selected place, when it was chosen on the list and not on the map. */
  const listedPlace = useRef<string | null>(null);
  const atlasLink = useRef<View>(null);
  const sheetFocus = useFocusReturn(isScreenReaderOn);
  const atlasFocus = useFocusReturn(isScreenReaderOn);

  useEffect(() => {
    if (listedPlace.current === selectedPlace) return;
    listedPlace.current = null;
    sheetFocus.forget();
  }, [selectedPlace, sheetFocus]);

  const closeAtlas = useCallback(() => {
    atlasFocus.closing();
    setShowAtlas(false);
  }, [atlasFocus]);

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
    if (!worldQuery.isOutdated) {
      return (
        <View style={{ flex: 1 }}>
          <WorldBand worldName={null} city={null} note={null} />
          {loading}
        </View>
      );
    }
    return (
      <FailureMessage
        error={worldQuery.error}
        isPaused={worldQuery.isPaused}
        art={REALM_ART}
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

  const distanceFromCity =
    selectedX !== null && selectedY !== null
      ? tilesBetween({ x: selectedX, y: selectedY }, { x: playerX, y: playerY })
      : null;

  const isSyncing = viewportQuery.isPending || viewportQuery.isRefetching;
  const isStale = viewportQuery.data?.cacheStatus === 'stale';
  // The notice above the map already says it.
  const showsStale = isStale && !worldQuery.isOutdated;
  const tiles = viewportQuery.data?.viewport.tiles;
  const hasMap = tiles !== undefined && tiles.length > 0;
  // Without a map its message says why, and no city could open a sheet. The atlas needs
  // the height.
  const listsCities = isScreenReaderOn && hasMap && !showAtlas;
  const hasSelection = hasMap && selectedX !== null && selectedY !== null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.bg.sunken }}>
      <BehindSheet>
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
        <WorldBand
          worldName={world.world.name}
          city={{ x: playerX, y: playerY }}
          note={!hasMap ? null : showsStale ? 'sync_stale' : isSyncing ? 'sync_working' : null}
        />
      </BehindSheet>
      <View style={{ flex: 1 }}>
        <BehindSheet style={{ flex: 1 }}>
          {/* The controls and the sheet float over the map. What only informs stays above it. */}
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
                <WorldArtLink
                  ref={atlasLink}
                  onPress={() => {
                    atlasFocus.openedBy(() => atlasLink.current);
                    setShowAtlas(true);
                  }}
                />
              }
              imageLabel={listsCities ? t('world.map_image') : null}
            />
          ) : !viewportQuery.data && !hasViewportFailed ? (
            loading
          ) : hasViewportFailed ? (
            <FailureMessage
              error={viewportQuery.error}
              isPaused={isViewportPaused}
              title={t('world.map_error')}
              art={REALM_ART}
              onRetry={viewportQuery.retry}
            />
          ) : (
            <SceneMessage
              tone="empty"
              title={t('world.map_empty')}
              detail={t('world.map_empty_hint')}
              art={REALM_ART}
              action={
                <Button
                  isLarge={isTablet}
                  title={t('world.refresh')}
                  disabled={viewportQuery.isFetching}
                  onPress={() => void viewportQuery.retry()}
                />
              }
            />
          )}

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
            place={selectedPlace}
            isScreenReaderOn={isScreenReaderOn}
            distance={distanceFromCity}
            onHeightChange={setSheetHeight}
            onClose={() => {
              sheetFocus.closing();
              clearSelection();
            }}
            onRetry={() => void viewportQuery.retry()}
            onReset={() => {
              sheetFocus.closing();
              useCameraStore.getState().resetTo(playerX, playerY);
            }}
            onEnterCity={() => {
              clearSelection();
              router.navigate('/(tabs)/city');
            }}
          />
        </BehindSheet>

        <WorldArtGallery open={showAtlas} onClose={closeAtlas} />
      </View>
      {/* Last, so the map's controls and the open sheet come before every city. */}
      {listsCities && (
        <CityList
          cities={world.cities}
          playerX={playerX}
          playerY={playerY}
          selectedX={selectedX}
          selectedY={selectedY}
          rowRefs={cityRows}
          onSelect={(x, y) => {
            const place = placeKey(x, y);
            listedPlace.current = place;
            sheetFocus.openedBy(() => cityRows.current.get(place));
            selectCoordinate(x, y);
          }}
        />
      )}
    </View>
  );
}
