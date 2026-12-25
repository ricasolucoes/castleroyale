import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { WorldTile } from '@castleroyale/contracts';

import { CastleFigure } from './CastleFigure';
import {
  homeCamera,
  mapOrigin,
  tileExtent,
  tileSizeForFrame,
  type MapFrame,
} from '@/features/world/rendering/camera';
import { CASTLE_BLEED } from '@/features/world/rendering/castle';
import type { TileBounds } from '@/features/world/rendering/cull';
import { GROUND_TILES } from '@/features/world/rendering/scenery';
import { LoadingMark } from '@/shared/components/LoadingMark';
import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type MapLoadingProps = {
  bounds: TileBounds;
  playerX: number;
  playerY: number;
  /** Draws the player's castle where the map will. False until the city is known. */
  showsCity: boolean;
  /** Terrain that has arrived while the map itself has not. */
  tiles?: readonly WorldTile[];
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const GROUND = require('../../../../assets/map/map_ground.jpg');

/** Where each repeat of the field starts, along one side of the frame. */
function repeats(origin: number, size: number, length: number): number[] {
  const first = (((origin % size) + size) % size) - size;
  return Array.from({ length: Math.ceil((length - first) / size) }, (_, i) => first + i * size);
}

/**
 * The map before its terrain: the bare field, at the scale and in the place the map
 * takes when it arrives, so that nothing jumps. No terrain is made up.
 *
 * Plain views, not Skia: in the browser this also covers the wait for Skia itself.
 */
export function MapLoading({ bounds, playerX, playerY, showsCity, tiles = [] }: MapLoadingProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [frame, setFrame] = useState<MapFrame | null>(null);

  const tileSize = frame ? tileSizeForFrame(frame, bounds, theme.minTouchTarget) : theme.minTouchTarget;
  const repeat = tileSize * GROUND_TILES;
  let city: { x: number; y: number } | null = null;
  let field = { x: 0, y: 0 };
  if (frame) {
    const extent = tileExtent(tiles) ?? bounds;
    const view = {
      frame,
      extent,
      homeX: playerX,
      homeY: playerY,
      tileSize,
      edgeSlack: 0,
      coveredBottom: 0,
    };
    const origin = mapOrigin(homeCamera(view), view);
    city = {
      x: origin.x + (playerX - extent.minX) * tileSize,
      y: origin.y + (playerY - extent.minY) * tileSize,
    };
    // The field repeats from the tile 0, 0 of the world, as in `drawField`.
    field = { x: origin.x - extent.minX * tileSize, y: origin.y - extent.minY * tileSize };
  }
  // The message goes on the roomier side of the city, never over it.
  const isBelow = !frame || !city || city.y + tileSize / 2 <= frame.height / 2 + tileSize;

  return (
    <View
      testID="map-loading"
      style={{ flex: 1, overflow: 'hidden', backgroundColor: theme.color.bg.sunken }}
      onLayout={({ nativeEvent: { layout } }) =>
        setFrame((current) =>
          current?.width === layout.width && current.height === layout.height
            ? current
            : { width: layout.width, height: layout.height },
        )
      }
    >
      {frame && city && (
        <View testID="map-loading-field" aria-hidden pointerEvents="none" style={StyleSheet.absoluteFill}>
          {repeats(field.y, repeat, frame.height).flatMap((top) =>
            repeats(field.x, repeat, frame.width).map((left) => (
              <Image
                key={`${left}:${top}`}
                source={GROUND}
                resizeMode="stretch"
                style={{ position: 'absolute', left, top, width: repeat, height: repeat }}
              />
            )),
          )}
          {showsCity && (
            <View
              testID="map-loading-city"
              style={{
                position: 'absolute',
                left: city.x - tileSize * CASTLE_BLEED,
                top: city.y - tileSize * CASTLE_BLEED,
              }}
            >
              <CastleFigure marker="player" tileSize={tileSize} />
            </View>
          )}
        </View>
      )}
      <View
        testID="map-loading-message"
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: theme.spacing.lg,
          right: theme.spacing.lg,
          alignItems: 'center',
          ...(isBelow
            ? { top: city ? city.y + tileSize * 1.5 : '55%' }
            : { bottom: frame!.height - city!.y + tileSize / 2 }),
        }}
      >
        {/* A panel of its own, as every other word over the map. */}
        <View
          accessible
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.spacing.md,
            paddingVertical: theme.spacing.sm,
            paddingHorizontal: theme.spacing.md,
            borderRadius: theme.radius.sm,
            backgroundColor: theme.color.hud.panel,
          }}
        >
          <LoadingMark color={theme.color.accent.bronze} />
          <Text variant="heading" style={{ flexShrink: 1 }}>
            {t('world.loading')}
          </Text>
        </View>
      </View>
    </View>
  );
}
