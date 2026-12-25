import type { WorldTile } from '@castleroyale/contracts';

import {
  clampCamera,
  homeCamera,
  mapOrigin,
  panCamera,
  revealTile,
  tileAtPoint,
  tileExtent,
  tileSizeForFrame,
  zoomCamera,
  type MapCamera,
  type MapView,
} from '../src/features/world/rendering/camera';
import {
  MAX_MAP_ZOOM,
  MIN_MAP_ZOOM,
  steppedZoom,
  zoomLimit,
} from '../src/features/world/state/cameraStore';

const HOME = { minX: 20, maxX: 28, minY: 14, maxY: 22 };
const EXTENT = { minX: 12, maxX: 36, minY: 6, maxY: 30 };
const REST: MapCamera = { x: 0, y: 0, zoom: 1 };

function viewFor(width: number, height: number, overrides: Partial<MapView> = {}): MapView {
  const frame = { width, height };
  return {
    frame,
    extent: EXTENT,
    homeX: 24,
    homeY: 18,
    tileSize: tileSizeForFrame(frame, HOME, 44),
    edgeSlack: 0,
    coveredBottom: 0,
    ...overrides,
  };
}

const FRAMES = [
  [360, 670],
  [412, 785],
  [820, 1050],
] as const;

/** Points of the frame left without map: left, top, right, bottom. */
function gaps(camera: MapCamera, view: MapView): number[] {
  const origin = mapOrigin(camera, view);
  const scale = view.tileSize * camera.zoom;
  const right = origin.x + (view.extent.maxX - view.extent.minX + 1) * scale;
  const bottom = origin.y + (view.extent.maxY - view.extent.minY + 1) * scale;
  return [origin.x, origin.y, view.frame.width - right, view.frame.height - bottom].map((gap) =>
    Math.max(0, gap),
  );
}

describe('world map camera', () => {
  it('measures the terrain actually loaded', () => {
    const tile = (x: number, y: number) => ({ x, y }) as WorldTile;
    expect(tileExtent([])).toBeNull();
    expect(tileExtent([tile(3, 9), tile(-2, 4), tile(5, 6)])).toEqual({
      minX: -2,
      maxX: 5,
      minY: 4,
      maxY: 9,
    });
  });

  it('never makes a tile smaller than a touch target, nor smaller than the window fits', () => {
    expect(tileSizeForFrame({ width: 360, height: 670 }, HOME, 44)).toBe(44);
    expect(tileSizeForFrame({ width: 820, height: 1050 }, HOME, 44)).toBeCloseTo(820 / 9);
  });

  it.each(FRAMES)('opens %ix%i centred on the city with no empty ground', (width, height) => {
    const view = viewFor(width, height);
    const camera = clampCamera(REST, view);
    expect(camera).toEqual(REST);
    expect(gaps(camera, view)).toEqual([0, 0, 0, 0]);
    expect(tileAtPoint(width / 2, height / 2, camera, view, [], 44)).toEqual({ x: 24, y: 18 });
  });

  it.each(FRAMES)('stops a drag at the edge of the map in %ix%i, at any zoom', (width, height) => {
    const view = viewFor(width, height);
    for (const zoom of [MIN_MAP_ZOOM, 1, MAX_MAP_ZOOM]) {
      for (const [dx, dy] of [
        [9999, 9999],
        [-9999, -9999],
      ] as const) {
        const camera = panCamera({ ...REST, zoom }, dx, dy, view);
        for (const gap of gaps(camera, view)) expect(gap).toBeCloseTo(0);
      }
    }
  });

  it('lets a drag past the top and bottom, where the HUD is, and never past the sides', () => {
    const view = viewFor(360, 670, { edgeSlack: 88 });
    const [left, top] = gaps(panCamera(REST, 9999, 9999, view), view);
    expect(left).toBeCloseTo(0);
    expect(top).toBeCloseTo(88);
  });

  it.each([
    ['north-west', { minX: 0, maxX: 20, minY: 0, maxY: 20 }, 1, 1],
    ['south-east', { minX: 43, maxX: 63, minY: 43, maxY: 63 }, 62, 62],
  ])('opens with a full frame when the city is in the %s corner of the world', (_, extent, x, y) => {
    // The slack the map really uses.
    const view = viewFor(360, 670, { extent, homeX: x, homeY: y, edgeSlack: 88 });
    const camera = homeCamera(view);
    for (const gap of gaps(camera, view)) expect(gap).toBeCloseTo(0);

    const origin = mapOrigin(camera, view);
    const cityX = origin.x + (x - extent.minX + 0.5) * 44;
    const cityY = origin.y + (y - extent.minY + 0.5) * 44;
    expect(tileAtPoint(cityX, cityY, camera, view, [], 44)).toEqual({ x, y });
    // A drag still reaches past that edge.
    expect(Math.max(...gaps(panCamera(camera, 0, y === 1 ? 999 : -999, view), view))).toBeCloseTo(88);
  });

  it('centres a map smaller than the frame', () => {
    const view = viewFor(360, 670, { extent: { minX: 23, maxX: 25, minY: 17, maxY: 19 } });
    const [left, top, right, bottom] = gaps(panCamera(REST, 500, 500, view), view);
    expect(left).toBeCloseTo(right!);
    expect(top).toBeCloseTo(bottom!);
  });

  it('reads the tile under the finger after a drag and after coming back', () => {
    const view = viewFor(360, 670);
    const dragged = panCamera(REST, -88, 44, view);
    expect(tileAtPoint(180, 335, dragged, view, [], 44)).toEqual({ x: 26, y: 17 });
    expect(tileAtPoint(180, 335, clampCamera(REST, view), view, [], 44)).toEqual({ x: 24, y: 18 });
  });

  it('keeps the terrain under the fingers while zooming, and still reads taps', () => {
    const view = viewFor(360, 670);
    const before = tileAtPoint(100, 200, REST, view, [], 44);
    const zoomed = zoomCamera(REST, 2.5, 100, 200, view);
    expect(zoomed.zoom).toBe(2.5);
    expect(tileAtPoint(100, 200, zoomed, view, [], 44)).toEqual(before);
  });

  it('gives a city a whole touch target only when the tiles are smaller than one', () => {
    const view = viewFor(360, 670);
    const city = [{ x: 24, y: 18 }];
    // 23pt right of the city's centre: the next tile at zoom 1...
    expect(tileAtPoint(203, 335, REST, view, city, 44)).toEqual({ x: 25, y: 18 });
    // ...and 20pt is still the city when a tile has shrunk to 33pt.
    expect(tileAtPoint(200, 335, { ...REST, zoom: 0.75 }, view, city, 44)).toEqual(city[0]);
    expect(tileAtPoint(200, 335, { ...REST, zoom: 0.75 }, view, [], 44)).toEqual({ x: 25, y: 18 });
  });

  it('reads nothing past the edge of the map', () => {
    const view = viewFor(360, 670, { edgeSlack: 88 });
    const corner = panCamera(REST, 9999, 9999, view);
    expect(tileAtPoint(10, 10, corner, view, [], 44)).toBeNull();
    expect(tileAtPoint(10, 90, corner, view, [], 44)).toEqual({ x: 12, y: 6 });
  });

  it('moves a selected tile clear of the sheet, and leaves a visible one alone', () => {
    const view = viewFor(360, 670, { coveredBottom: 200 });
    expect(revealTile(18, REST, view, 44)).toEqual(REST);

    const camera = revealTile(24, REST, view, 44);
    const bottom = mapOrigin(camera, view).y + (25 - EXTENT.minY) * 44;
    expect(bottom).toBeCloseTo(670 - 200 - 44);
  });

  it.each([
    ['in from a pinch between two stops', 1.3, 1, 1.6],
    ['out from a pinch between two stops', 1.3, -1, 1],
    ['past a stop too near to show', 1.55, 1, 2.5],
    ['to the limit, however near', 3.95, 1, MAX_MAP_ZOOM],
    ['to the other limit, however near', 0.76, -1, MIN_MAP_ZOOM],
    ['nowhere past the top', MAX_MAP_ZOOM, 1, MAX_MAP_ZOOM],
    ['nowhere past the bottom', MIN_MAP_ZOOM, -1, MIN_MAP_ZOOM],
  ] as const)('steps the zoom %s', (_name, from, direction, to) => {
    expect(steppedZoom(from, direction)).toBe(to);
  });

  it('is at a zoom limit only when it is reached', () => {
    expect([MIN_MAP_ZOOM, 0.76, 1, 3.99, MAX_MAP_ZOOM].map(zoomLimit)).toEqual([
      'min',
      null,
      null,
      null,
      'max',
    ]);
  });
});
