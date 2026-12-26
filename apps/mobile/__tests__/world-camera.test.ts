import type { WorldTile } from '@castleroyale/contracts';

import {
  cityBearing,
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

it('points back to the city from the viewport centre independently of zoom', () => {
  expect(cityBearing({ ...REST, zoom: 2 })).toBeNull();
  expect(cityBearing({ ...REST, x: 0.1 })).toBeNull();
  for (const zoom of [0.75, 1, 2]) {
    for (const [x, y] of [[1, 0], [-1, 0], [0, -1], [0, 1], [-3, -4]] as const) {
      const angle = cityBearing({ x, y, zoom })!;
      expect(Math.cos(angle)).toBeCloseTo(-x / Math.hypot(x, y));
      expect(Math.sin(angle)).toBeCloseTo(-y / Math.hypot(x, y));
    }
  }
});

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

  it('lets a drag past the top and bottom, where the buttons are, and never past the sides', () => {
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

  describe('with a tile selected', () => {
    const SHEET = 254;
    /** Room around the tile, in tiles: to each side of the frame, and down to the sheet. */
    const room = (tile: { x: number; y: number }, camera: MapCamera, view: MapView) => {
      const origin = mapOrigin(camera, view);
      const scale = view.tileSize * camera.zoom;
      const left = origin.x + (tile.x - view.extent.minX) * scale;
      const top = origin.y + (tile.y - view.extent.minY) * scale;
      return {
        left: left / scale,
        right: (view.frame.width - left - scale) / scale,
        top: top / scale,
        bottom: (view.frame.height - view.coveredBottom - top - scale) / scale,
      };
    };
    const open = (width: number, height: number, overrides: Partial<MapView> = {}) =>
      viewFor(width, height, { edgeSlack: 88, coveredBottom: SHEET, ...overrides });

    it.each([
      ['left', { x: 20, y: 17 }, 'x', -1],
      ['right', { x: 28, y: 17 }, 'x', 1],
      ['top', { x: 24, y: 11 }, 'y', -1],
      ['bottom', { x: 24, y: 24 }, 'y', 1],
    ] as const)('slides one near the %s only that way, until it has room', (_side, tile, axis, way) => {
      const view = open(360, 670);
      const camera = revealTile(tile, REST, view);
      expect(Math.sign(camera[axis])).toBe(way);
      expect(camera[axis === 'x' ? 'y' : 'x']).toBe(0);
      const { left, right, top, bottom } = room(tile, camera, view);
      expect(Math.min(left, right)).toBeGreaterThan(1.14);
      expect(top).toBeGreaterThan(0.14);
      expect(bottom).toBeGreaterThan(2.14);
      // Once there, a second measure of the same sheet moves nothing.
      expect(revealTile(tile, camera, view)).toEqual(camera);
    });

    it('leaves one alone that already has the room', () => {
      expect(revealTile({ x: 25, y: 16 }, REST, open(360, 670))).toEqual(REST);
      expect(revealTile({ x: 24, y: 18 }, REST, open(820, 1050))).toEqual(REST);
    });

    it.each([
      [360, 688],
      [412, 803],
    ])('shows the city three left and two below the one selected in %ix%i', (width, height) => {
      const view = open(width, height);
      const { left, bottom } = room({ x: 21, y: 20 }, revealTile({ x: 24, y: 18 }, REST, view), view);
      expect(left).toBeGreaterThanOrEqual(0);
      expect(bottom).toBeGreaterThanOrEqual(0);
    });

    it.each([
      [320, 580],
      [360, 688],
      [412, 803],
      [820, 1050],
    ])('gives up ground, never the tile, at the closest zoom in %ix%i', (width, height) => {
      const view = open(width, height);
      for (const tile of [{ x: 20, y: 14 }, { x: 28, y: 22 }, { x: 24, y: 18 }]) {
        const around = room(tile, revealTile(tile, { ...REST, zoom: MAX_MAP_ZOOM }, view), view);
        for (const side of Object.values(around)) expect(side).toBeGreaterThan(0.1);
      }
    });

    it('keeps a sliver of ground between the frame of the tile and the top edge', () => {
      const view = open(360, 670);
      const tile = { x: 24, y: 11 };
      expect(room(tile, revealTile(tile, REST, view), view).top).toBeCloseTo(0.2 + 0.25);
    });

    it.each([
      [360, 659],
      [412, 774],
    ])('puts it in the middle of the free height when the room does not fit in %ix%i', (width, height) => {
      const view = open(width, height);
      for (const tile of [{ x: 25, y: 20 }, { x: 24, y: 17 }]) {
        const camera = revealTile(tile, { ...REST, zoom: MAX_MAP_ZOOM }, view);
        const { top, bottom } = room(tile, camera, view);
        expect(top).toBeCloseTo(bottom);
        expect(top).toBeGreaterThan(0.2);
        // A second measure of the same sheet moves nothing.
        const again = revealTile(tile, camera, view);
        expect(again.x).toBeCloseTo(camera.x);
        expect(again.y).toBeCloseTo(camera.y);
      }
    });

    it('is not cut in a frame with hardly more than its height', () => {
      const view = open(915, 300, { coveredBottom: 230 });
      const { top, bottom } = room({ x: 24, y: 18 }, revealTile({ x: 24, y: 18 }, REST, view), view);
      expect(top).toBeGreaterThanOrEqual(0);
      expect(bottom).toBeGreaterThanOrEqual(0);
    });

    it.each([
      [EXTENT.minX, EXTENT.minY],
      [EXTENT.maxX, EXTENT.maxY],
    ])('stops at the edge of the map for tile %i,%i, still in sight', (x, y) => {
      const view = open(360, 670);
      const camera = revealTile({ x, y }, REST, view);
      expect(clampCamera(camera, view)).toEqual(camera);
      const { left, right, top, bottom } = room({ x, y }, camera, view);
      expect(Math.min(left, right)).toBeCloseTo(0);
      expect(Math.min(top, bottom)).toBeGreaterThanOrEqual(0);
    });

    describe('with another city at the edge of the sheet', () => {
      // At rest in this frame, the sheet cuts row 20 at a quarter of its height.
      const TILE = { x: 25, y: 16 };
      const view = open(360, 670, { coveredBottom: 670 - (670 / 2 + 1.75 * 44) });

      it('brings that city up whole, once', () => {
        const cut = { x: 21, y: 20 };
        expect(room(cut, REST, view).bottom).toBeCloseTo(-0.75);
        const camera = revealTile(TILE, REST, view, [TILE, cut]);
        expect(room(cut, camera, view).bottom).toBeCloseTo(0);
        expect(camera.x).toBe(0);
        expect(room(TILE, camera, view).top).toBeGreaterThan(0.45);
        expect(revealTile(TILE, camera, view, [TILE, cut])).toEqual(camera);
      });

      it.each([
        ['whole above it', { x: 21, y: 19 }],
        ['whole under it', { x: 21, y: 21 }],
        ['cut, but past the side of the frame', { x: 34, y: 20 }],
      ])('moves nothing for a city %s', (_where, city) => {
        expect(revealTile(TILE, REST, view, [TILE, city])).toEqual(REST);
      });

      it('moves nothing if another city would go past the top', () => {
        const atTheTop = { x: 24, y: 11 };
        expect(room(atTheTop, REST, view).top).toBeGreaterThan(0);
        expect(room(atTheTop, REST, view).top).toBeLessThan(0.75);
        expect(revealTile(TILE, REST, view, [{ x: 21, y: 20 }, atTheTop])).toEqual(REST);
      });

      it('moves nothing if the tile would lose its own room at the top', () => {
        const tile = { x: 24, y: 11 };
        const alone = revealTile(tile, REST, view);
        const row = Math.floor(18 + alone.y + 0.5 + 1.75);
        const cut = { x: 21, y: row };
        expect(room(cut, alone, view).bottom).toBeLessThan(0);
        expect(room(cut, alone, view).bottom).toBeGreaterThan(-1);
        expect(revealTile(tile, REST, view, [cut])).toEqual(alone);
      });
    });

    it('stays where it is when the sheet closes, away from the edge of the map', () => {
      const view = open(360, 670);
      for (const tile of [{ x: 20, y: 11 }, { x: 28, y: 24 }]) {
        const camera = revealTile(tile, REST, view);
        expect(clampCamera(camera, { ...view, coveredBottom: 0 })).toEqual(camera);
      }
    });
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
