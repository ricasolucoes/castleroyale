/**
 * Pure camera maths for the world map: framing, drag limits and tap-to-tile.
 *
 * The camera is held in TILES, as an offset from the centre of the player's
 * city, never in pixels. The same camera therefore survives a rotation or a
 * resized frame, and one set of formulas both draws the map and reads a tap, so
 * the two cannot disagree. The functions marked `worklet` also run on the UI
 * thread; the others are for the JS thread only.
 */

import type { WorldTile } from '@castleroyale/contracts';

import type { TileBounds } from './cull';

export type MapFrame = { width: number; height: number };
export type MapCamera = { x: number; y: number; zoom: number };

/** What the camera moves over. Constant between two loads or two layouts. */
export type MapView = {
  frame: MapFrame;
  /** The terrain actually loaded; its edge is the edge of the map. */
  extent: TileBounds;
  /** The player's city, where the camera rests at offset 0. */
  homeX: number;
  homeY: number;
  /** Tile edge at zoom 1, in points. */
  tileSize: number;
  /**
   * How far past the top and bottom of the map a drag may go, in points: the HUD
   * sits there, and would otherwise hide the tiles of those edges for good.
   */
  edgeSlack: number;
  /** Points at the bottom of the frame covered by the open sheet. */
  coveredBottom: number;
};

/** The rectangle the loaded tiles span, or null when there are none. */
export function tileExtent(tiles: readonly WorldTile[]): TileBounds | null {
  const first = tiles[0];
  if (!first) return null;

  const extent = { minX: first.x, maxX: first.x, minY: first.y, maxY: first.y };
  for (const tile of tiles) {
    extent.minX = Math.min(extent.minX, tile.x);
    extent.maxX = Math.max(extent.maxX, tile.x);
    extent.minY = Math.min(extent.minY, tile.y);
    extent.maxY = Math.max(extent.maxY, tile.y);
  }
  return extent;
}

/** `home` fits across the shortest edge, unless that makes a tile too small to tap. */
export function tileSizeForFrame(frame: MapFrame, home: TileBounds, minTileSize: number): number {
  const across = Math.max(1, home.maxX - home.minX + 1, home.maxY - home.minY + 1);
  return Math.max(minTileSize, Math.min(frame.width, frame.height) / across);
}

function clampAxis(offset: number, min: number, max: number): number {
  'worklet';
  // A map narrower than the frame has nothing to pan to: it sits in the middle.
  if (min > max) return (min + max) / 2;
  return Math.min(max, Math.max(min, offset));
}

export function clampCamera(camera: MapCamera, view: MapView): MapCamera {
  'worklet';
  const scale = view.tileSize * camera.zoom;
  const halfX = view.frame.width / 2 / scale;
  const halfY = view.frame.height / 2 / scale;
  const slack = view.edgeSlack / scale;
  const homeX = view.homeX + 0.5;
  const homeY = view.homeY + 0.5;

  return {
    zoom: camera.zoom,
    x: clampAxis(
      camera.x,
      view.extent.minX + halfX - homeX,
      view.extent.maxX + 1 - halfX - homeX,
    ),
    y: clampAxis(
      camera.y,
      view.extent.minY - slack + halfY - homeY,
      view.extent.maxY + 1 + slack + view.coveredBottom / scale - halfY - homeY,
    ),
  };
}

/**
 * Where the camera rests: on the city, or as near to it as the map's edge lets a
 * full frame be. The HUD's slack is for reaching an edge, not for opening on it.
 */
export function homeCamera(view: MapView): MapCamera {
  'worklet';
  return clampCamera({ x: 0, y: 0, zoom: 1 }, { ...view, edgeSlack: 0, coveredBottom: 0 });
}

/** How far the camera may sit from home and still count as there: in tiles, and in zoom. */
const HOME_OFFSET_TOLERANCE = 0.25;
const HOME_ZOOM_TOLERANCE = 0.05;

/** Whether the map has left the framing it opened with. */
export function isAwayFromHome(camera: MapCamera, view: MapView): boolean {
  'worklet';
  const home = homeCamera(view);
  return (
    Math.abs(camera.zoom - home.zoom) > HOME_ZOOM_TOLERANCE ||
    Math.hypot(camera.x - home.x, camera.y - home.y) > HOME_OFFSET_TOLERANCE
  );
}

export function panCamera(camera: MapCamera, dx: number, dy: number, view: MapView): MapCamera {
  'worklet';
  const scale = view.tileSize * camera.zoom;
  return clampCamera({ zoom: camera.zoom, x: camera.x - dx / scale, y: camera.y - dy / scale }, view);
}

/** Zooms around a point of the frame: the terrain under the fingers stays under them. */
export function zoomCamera(
  camera: MapCamera,
  zoom: number,
  focalX: number,
  focalY: number,
  view: MapView,
): MapCamera {
  'worklet';
  const shift = 1 / (view.tileSize * camera.zoom) - 1 / (view.tileSize * zoom);
  return clampCamera(
    {
      zoom,
      x: camera.x + (focalX - view.frame.width / 2) * shift,
      y: camera.y + (focalY - view.frame.height / 2) * shift,
    },
    view,
  );
}

/** Where the map's own origin, the top-left corner of `extent`, lands in the frame. */
export function mapOrigin(camera: MapCamera, view: MapView): { x: number; y: number } {
  'worklet';
  const scale = view.tileSize * camera.zoom;
  return {
    x: view.frame.width / 2 - (view.homeX + 0.5 + camera.x - view.extent.minX) * scale,
    y: view.frame.height / 2 - (view.homeY + 0.5 + camera.y - view.extent.minY) * scale,
  };
}

/**
 * The tile under a point of the frame, or null past the edge of the map.
 *
 * A city wins inside a full touch target around its centre. That only reaches
 * into a neighbour when the player has zoomed out below one target per tile.
 */
export function tileAtPoint(
  pointX: number,
  pointY: number,
  camera: MapCamera,
  view: MapView,
  cities: readonly { x: number; y: number }[],
  touchTarget: number,
): { x: number; y: number } | null {
  const scale = view.tileSize * camera.zoom;
  const origin = mapOrigin(camera, view);
  const tileX = (pointX - origin.x) / scale + view.extent.minX;
  const tileY = (pointY - origin.y) / scale + view.extent.minY;

  let nearest: { x: number; y: number } | null = null;
  let nearestDistance = touchTarget / 2;
  for (const city of cities) {
    const distance = Math.hypot(tileX - city.x - 0.5, tileY - city.y - 0.5) * scale;
    if (distance <= nearestDistance) {
      nearestDistance = distance;
      nearest = { x: city.x, y: city.y };
    }
  }
  if (nearest) return nearest;

  const x = Math.floor(tileX);
  const y = Math.floor(tileY);
  const { minX, maxX, minY, maxY } = view.extent;
  return x >= minX && x <= maxX && y >= minY && y <= maxY ? { x, y } : null;
}

/** Slides the map up just enough to keep a selected tile clear of the open sheet. */
export function revealTile(tileY: number, camera: MapCamera, view: MapView, gap: number): MapCamera {
  'worklet';
  const scale = view.tileSize * camera.zoom;
  const bottom = mapOrigin(camera, view).y + (tileY + 1 - view.extent.minY) * scale;
  const hidden = view.coveredBottom > 0 ? bottom + gap - (view.frame.height - view.coveredBottom) : 0;
  return clampCamera({ ...camera, y: camera.y + Math.max(0, hidden) / scale }, view);
}
