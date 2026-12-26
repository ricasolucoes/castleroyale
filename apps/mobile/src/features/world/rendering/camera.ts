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
   * How far past the top and bottom of the map a drag may go, in points: the buttons
   * sit there, and would otherwise hide the tiles of those edges for good.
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
 * full frame be. The slack is for reaching an edge, not for opening on it.
 */
export function homeCamera(view: MapView): MapCamera {
  'worklet';
  return clampCamera({ x: 0, y: 0, zoom: 1 }, { ...view, edgeSlack: 0, coveredBottom: 0 });
}

/** How far the camera may sit from home and still count as there: in tiles, and in zoom. */
const HOME_OFFSET_TOLERANCE = 0.25;
const HOME_ZOOM_TOLERANCE = 0.05;

/** Clockwise from screen right. Camera offsets are in tiles from the player's city. */
export function cityBearing(camera: MapCamera): number | null {
  'worklet';
  if (Math.hypot(camera.x, camera.y) <= HOME_OFFSET_TOLERANCE) return null;
  return Math.atan2(-camera.y, -camera.x);
}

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
 * into a neighbour when the player has zoomed out below one target per tile. `roof` is how
 * far over its own tile a castle stands, in tiles: there it is what the finger is on, unless
 * another city is.
 */
export function tileAtPoint(
  pointX: number,
  pointY: number,
  camera: MapCamera,
  view: MapView,
  cities: readonly { x: number; y: number }[],
  touchTarget: number,
  roof = 0,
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
  const isCity = (cityX: number, cityY: number) =>
    cities.some((city) => city.x === cityX && city.y === cityY);
  if (y + 1 - tileY <= roof && isCity(x, y + 1) && !isCity(x, y)) return { x, y: y + 1 };

  const { minX, maxX, minY, maxY } = view.extent;
  return x >= minX && x <= maxX && y >= minY && y <= maxY ? { x, y } : null;
}

/** How far outside the selected tile its frame sits, as a fraction of the tile. */
export const SELECTION_GAP = 0.14;
/** The same, out to the dark edge of that frame. */
const SELECTION_REACH = 0.2;

/** What stays in sight around the frame of the selected tile, in tiles. */
const REVEAL_SIDE = 1;
const REVEAL_ABOVE = 0.25;
const REVEAL_BELOW = 2;

/**
 * How far to slide, in points, for the span to lie between two limits: the least that
 * does, and nothing for less than the eye can see. The near limit wins if both cannot hold.
 */
function slideBetween(start: number, size: number, near: number, far: number): number {
  'worklet';
  const slide = Math.min(start - near, Math.max(0, start + size - far));
  return Math.abs(slide) < 0.5 ? 0 : slide;
}

/**
 * How far up, in points, brings whole a city in sight that the edge of the sheet cuts: less
 * than a tile, and nothing if that would push another city past the top of the frame.
 */
function liftForCutCity(
  camera: MapCamera,
  view: MapView,
  cities: readonly { x: number; y: number }[],
  floor: number,
): number {
  'worklet';
  const { frame, extent } = view;
  const scale = view.tileSize * camera.zoom;
  const origin = mapOrigin(camera, view);

  // Tiles stand in rows: every city cut by the same edge is cut at the same height.
  let lift = 0;
  let headroom = Infinity;
  for (const city of cities) {
    const left = origin.x + (city.x - extent.minX) * scale;
    if (left + scale <= 0 || left >= frame.width) continue;
    const top = origin.y + (city.y - extent.minY) * scale;
    if (top >= 0) headroom = Math.min(headroom, top);
    if (floor - top >= 0.5 && top + scale - floor >= 0.5) lift = top + scale - floor;
  }
  return lift <= headroom ? lift : 0;
}

/**
 * Slides the map just enough to show a selected tile with its frame and the ground around
 * it: a tile on either side, two above the open sheet and a sliver at the top. Where the
 * height does not hold that, as at a high zoom, the tile goes to the middle of what is free.
 * Another city the edge of the sheet would cut comes up whole, if the tile can spare the room.
 */
export function revealTile(
  tile: { x: number; y: number },
  camera: MapCamera,
  view: MapView,
  cities: readonly { x: number; y: number }[] = [],
): MapCamera {
  'worklet';
  const { frame, extent } = view;
  const scale = view.tileSize * camera.zoom;
  const origin = mapOrigin(camera, view);
  const reach = SELECTION_REACH * scale;

  const side = Math.max(0, Math.min(reach + REVEAL_SIDE * scale, (frame.width - scale) / 2));

  const floor = Math.max(0, frame.height - view.coveredBottom);
  const spare = Math.max(0, floor - scale);
  const roomAbove = reach + REVEAL_ABOVE * scale;
  const roomBelow = reach + REVEAL_BELOW * scale;
  const fits = roomAbove + roomBelow <= spare;
  const above = fits ? roomAbove : spare / 2;
  const below = fits ? roomBelow : spare / 2;

  const left = origin.x + (tile.x - extent.minX) * scale;
  const top = origin.y + (tile.y - extent.minY) * scale;
  const revealed = clampCamera(
    {
      zoom: camera.zoom,
      x: camera.x + slideBetween(left, scale, side, frame.width - side) / scale,
      y: camera.y + slideBetween(top, scale, above, floor - below) / scale,
    },
    view,
  );
  if (!fits) return revealed;

  const lift = liftForCutCity(revealed, view, cities, floor);
  const revealedTop = mapOrigin(revealed, view).y + (tile.y - extent.minY) * scale;
  return lift > 0 && revealedTop - lift >= roomAbove
    ? clampCamera({ ...revealed, y: revealed.y + lift / scale }, view)
    : revealed;
}
