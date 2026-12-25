import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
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

/** Every line of the grid that crosses a frame this long, given where one of them falls. */
function gridLines(origin: number, tileSize: number, length: number): number[] {
  const first = ((origin % tileSize) + tileSize) % tileSize;
  return Array.from({ length: Math.ceil((length - first) / tileSize) }, (_, i) => first + i * tileSize);
}

/**
 * The map before its terrain: the bare grid, at the scale and in the place the map
 * takes when it arrives, so that nothing jumps. No terrain is made up.
 *
 * Plain views, not Skia: in the browser this also covers the wait for Skia itself.
 */
export function MapLoading({ bounds, playerX, playerY, showsCity, tiles = [] }: MapLoadingProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [frame, setFrame] = useState<MapFrame | null>(null);

  const tileSize = frame ? tileSizeForFrame(frame, bounds, theme.minTouchTarget) : theme.minTouchTarget;
  let city: { x: number; y: number } | null = null;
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
  }
  // `border.subtle` is all but lost on the light ground, and `hud.edge` too loud on the dark one.
  const lineColor = theme.name === 'light' ? theme.color.hud.edge : theme.color.border.subtle;
  const line = { position: 'absolute', backgroundColor: lineColor } as const;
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
        <View testID="map-loading-grid" aria-hidden pointerEvents="none" style={StyleSheet.absoluteFill}>
          {gridLines(city.x, tileSize, frame.width).map((x) => (
            <View key={`x${x}`} style={[line, { left: x - 0.5, top: 0, bottom: 0, width: 1 }]} />
          ))}
          {gridLines(city.y, tileSize, frame.height).map((y) => (
            <View key={`y${y}`} style={[line, { top: y - 0.5, left: 0, right: 0, height: 1 }]} />
          ))}
          {showsCity && (
            <View
              testID="map-loading-city"
              style={{
                position: 'absolute',
                left: city.x - tileSize * CASTLE_BLEED,
                top: city.y - tileSize * CASTLE_BLEED,
              }}
            >
              {/* No terrain under it yet: on the bare ground the map's own edge is lost. */}
              <CastleFigure marker="player" tileSize={tileSize} ground="sheet" />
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
        {/* The ground's own colour: it clears the grid from behind the words. */}
        <View
          accessible
          accessibilityRole="alert"
          accessibilityLabel={t('world.loading')}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.spacing.md,
            paddingVertical: theme.spacing.sm,
            paddingHorizontal: theme.spacing.md,
            backgroundColor: theme.color.bg.sunken,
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
