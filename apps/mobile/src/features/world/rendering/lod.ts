export type MapLod = 'far' | 'mid' | 'near';

/** Tile edge on screen, in points, from which a terrain mark still reads as a shape. */
export const MID_LOD_TILE = 28;
export const NEAR_LOD_TILE = 132;

/**
 * Detail follows the size a tile really has on the screen. Zoom alone says
 * nothing: zoom 1 is a 44pt tile on a phone and a 91pt one on a tablet.
 */
export function lodForTileSize(tileSizeOnScreen: number): MapLod {
  'worklet';
  if (tileSizeOnScreen >= NEAR_LOD_TILE) return 'near';
  if (tileSizeOnScreen >= MID_LOD_TILE) return 'mid';

  return 'far';
}
