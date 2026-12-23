import { useQuery } from '@tanstack/react-query';
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

import type { MapCanvasProps } from './MapCanvas';
import { Button } from '@/shared/components/Button';
import { SceneMessage } from '@/shared/components/SceneMessage';
import { useTranslation } from '@/i18n/useTranslation';

/** Copied out of node_modules by `setup-skia-web`, which the `web` script runs. */
const CANVASKIT_URL = '/canvaskit.wasm';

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
    throw new Error(`${CANVASKIT_URL} is not available (${response.status})`);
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
    queryKey: ['client', 'map-canvas'],
    queryFn: loadMapCanvas,
    staleTime: Infinity,
    gcTime: Infinity,
  });

  if (map.isPending) {
    return <SceneMessage tone="working" title={t('world.loading')} />;
  }

  if (map.isError) {
    return (
      <SceneMessage
        tone="problem"
        title={t('errors.network')}
        action={
          <Button
            title={t('common.retry')}
            variant="secondary"
            onPress={() => void map.refetch()}
          />
        }
      />
    );
  }

  const { MapCanvas } = map.data;
  return <MapCanvas {...props} />;
}
