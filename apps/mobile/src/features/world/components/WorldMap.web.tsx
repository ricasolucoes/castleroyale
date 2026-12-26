import { useQuery } from '@tanstack/react-query';
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

import type { MapCanvasProps } from './MapCanvas';
import { MapLoading } from './MapLoading';
import { UnexpectedResponseError } from '@/api/client';
import { REALM_ART } from '@/shared/components/buildingArt';
import { FailureMessage } from '@/shared/components/FailureMessage';
import { useIsAwaitingConnection } from '@/shared/utils/useIsAwaitingConnection';
import { useIsOutdated } from '@/shared/utils/useIsOutdated';
import { useQueryRetry } from '@/shared/utils/useQueryRetry';
import { useTranslation } from '@/i18n/useTranslation';

/** Copied out of node_modules by `setup-skia-web`, which the `web` script runs. */
const CANVASKIT_URL = '/canvaskit.wasm';

const MAP_CANVAS_KEY = ['client', 'map-canvas'];

/**
 * Skia reads `global.CanvasKit` once, when its module is first evaluated, so
 * MapCanvas may only be imported after CanvasKit is in place.
 *
 * The binary is fetched here rather than by `LoadSkiaWeb` because that function
 * keeps its first promise forever: a failed download inside it could never be
 * retried without reloading the page, and a reload signs the player out.
 */
async function loadMapCanvas() {
  const response = await fetch(CANVASKIT_URL);
  const binary = await response.arrayBuffer();
  // A dev server answers a missing file with its HTML page and a 200.
  if (!response.ok || !WebAssembly.validate(binary)) {
    throw new UnexpectedResponseError(response.status);
  }

  const url = URL.createObjectURL(new Blob([binary], { type: 'application/wasm' }));
  try {
    await LoadSkiaWeb({ locateFile: () => url });
  } finally {
    URL.revokeObjectURL(url);
  }

  return import('./MapCanvas');
}

export function WorldMap(props: MapCanvasProps) {
  const { t } = useTranslation();
  const map = useQuery({
    queryKey: MAP_CANVAS_KEY,
    queryFn: loadMapCanvas,
    staleTime: Infinity,
    gcTime: Infinity,
    networkMode: 'offlineFirst',
  });
  const isOutdated = useIsOutdated(map);
  const isPaused = useIsAwaitingConnection(map);
  const retry = useQueryRetry(MAP_CANVAS_KEY, map);

  if (!map.data && !isOutdated) {
    // The same wait the screen shows for the terrain, which this one follows.
    return (
      <MapLoading
        tiles={props.tiles}
        bounds={props.bounds}
        playerX={props.playerX}
        playerY={props.playerY}
        showsCity={props.cities?.some((city) => city.is_player_city) ?? false}
      />
    );
  }

  if (!map.data) {
    return (
      <FailureMessage
        error={map.error}
        isPaused={isPaused}
        title={t('world.map_error')}
        art={REALM_ART}
        onRetry={retry}
      />
    );
  }

  const { MapCanvas } = map.data;
  return <MapCanvas {...props} />;
}
