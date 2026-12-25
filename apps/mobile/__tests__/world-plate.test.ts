import type { MapCamera, MapView } from '../src/features/world/rendering/camera';
import { clampCamera } from '../src/features/world/rendering/camera';
import {
  placePlates,
  tilesToNeighbour,
  wrapName,
  type PlateLimits,
} from '../src/features/world/rendering/plate';

const VIEW: MapView = {
  frame: { width: 360, height: 658 },
  extent: { minX: 12, maxX: 36, minY: 6, maxY: 30 },
  homeX: 24,
  homeY: 18,
  tileSize: 44,
  edgeSlack: 88,
  coveredBottom: 0,
};
const LIMITS: PlateLimits = { gap: 8, corner: { width: 60, height: 105 }, bottom: { home: 62, away: 62 } };
const SIZE = { width: 130, height: 34 };

/** The camera that puts the middle of the player's city at a point of the frame. */
const cityAt = (x: number, y: number, zoom = 1, view = VIEW): MapCamera => ({
  x: (view.frame.width / 2 - x) / (view.tileSize * zoom),
  y: (view.frame.height / 2 - y) / (view.tileSize * zoom),
  zoom,
});
const place = (x: number, y: number, zoom = 1, view = VIEW, size = SIZE) =>
  placePlates([{ x: 24, y: 18 }], [size], cityAt(x, y, zoom, view), view, LIMITS)[0]!;

describe('placePlates', () => {
  it('hangs under the castle, in the middle, where there is room', () => {
    const { x, y, opacity } = place(180, 300);
    expect(x).toBeCloseTo(180 - SIZE.width / 2);
    expect(y).toBeCloseTo(322);
    expect(opacity).toBe(1);
  });

  it.each([0.75, 1, 1.6, 2.5, 4])(
    'stays whole inside the map and off the buttons at zoom %s, wherever the castle is',
    (zoom) => {
      for (let x = -20; x <= 380; x += 5) {
        for (let y = -20; y <= 690; y += 5) {
          const at = place(x, y, zoom);
          if (at.opacity === 0) continue;
          expect(at.x).toBeGreaterThanOrEqual(8);
          expect(at.x + SIZE.width).toBeLessThanOrEqual(352);
          expect(at.y).toBeGreaterThanOrEqual(8);
          expect(at.y + SIZE.height).toBeLessThanOrEqual(658 - 62 - 8);
          const isBesideZoom = at.y < 105 && at.x + SIZE.width > 300;
          expect(isBesideZoom).toBe(false);
        }
      }
    },
  );

  it('never covers its own castle', () => {
    for (let y = 60; y <= 640; y += 2) {
      const at = place(180, y);
      const isUnder = at.y >= y + 0.4 * 44;
      const isOver = at.y + SIZE.height <= y - 0.95 * 44;
      expect(isUnder || isOver).toBe(true);
    }
  });

  it.each([
    ['left', -28, 300],
    ['right', 388, 300],
    ['top', 180, -18],
    ['bottom', 180, 700],
  ])('goes away with a castle past the %s edge', (_, x, y) => {
    expect(place(x, y).opacity).toBe(0);
  });

  it('moves with no jump along the edges and towards the zoom buttons', () => {
    for (let y = 40; y < 500; y += 1) {
      const [from, to] = [place(350, y), place(350, y + 1)];
      if (from.opacity && to.opacity) expect(Math.abs(to.x - from.x)).toBeLessThan(3);
    }
    for (let x = 0; x < 360; x += 1) {
      const [from, to] = [place(x, 300), place(x + 1, 300)];
      if (from.opacity && to.opacity) expect(Math.abs(to.x - from.x)).toBeLessThanOrEqual(1.001);
    }
  });

  it('stays above an open sheet, and uses the corner of the buttons that are gone', () => {
    const view = { ...VIEW, coveredBottom: 300 };
    const low = place(180, 340, 1, view);
    expect(low.y + SIZE.height).toBeLessThanOrEqual(350);
    expect(place(180, 420, 1, view).opacity).toBe(0);
    expect(place(330, 40, 1, view).x + SIZE.width).toBeCloseTo(352);
  });

  it('goes over its castle at the side of the map, off the plate of the next city', () => {
    const cities = [
      { x: 24, y: 18 },
      { x: 26, y: 18 },
    ];
    const size = { width: 84, height: 50 };
    const [first, next] = placePlates(cities, [size, size], cityAt(5, 300), VIEW, LIMITS);
    expect(next).toEqual({ x: 93 - 42, y: 322, opacity: 1 });
    expect(first!.x).toBe(8);
    expect(first!.y + size.height).toBeLessThanOrEqual(300 - 0.95 * 44);
  });

  it('makes room for the button that returns to the city only away from it', () => {
    const limits = { ...LIMITS, bottom: { home: 60, away: 130 } };
    const low = [{ x: 24, y: 22 }];
    const at = (x: number) => placePlates(low, [SIZE], { x, y: 0, zoom: 1 }, VIEW, limits)[0]!;
    expect(at(0).y).toBeCloseTo(658 / 2 + 4.5 * 44);
    expect(at(1).y + SIZE.height).toBeLessThanOrEqual(658 / 2 + (4 - 0.95) * 44);
  });

  it('is either whole or gone, and shows only with enough of its castle', () => {
    // The castle is 54.56 wide: a third of it in sight, then half.
    expect(place(-9, 300).opacity).toBe(0);
    expect(place(0, 300).opacity).toBe(1);
    expect(place(369, 300).opacity).toBe(0);
    // The same from the top, where only its foot is left.
    expect(place(180, 0).opacity).toBe(0);
    expect(place(180, 12).opacity).toBe(1);
    // Only a corner of it.
    expect(place(0, 12).opacity).toBe(0);
    for (let x = -40; x <= 400; x += 3) expect([0, 1]).toContain(place(x, 300).opacity);
  });

  it('counts what the zoom buttons cover as out of sight', () => {
    expect(place(325, 60).opacity).toBe(0);
    expect(place(325, 60, 1, { ...VIEW, coveredBottom: 200 }).opacity).toBe(1);
  });

  it('leaves a gap to the plate of the city above when it goes over its castle', () => {
    const cities = [
      { x: 24, y: 18 },
      { x: 25, y: 20 },
    ];
    const sizes = [
      { width: 116, height: 18 },
      { width: 103, height: 34 },
    ];
    const [first, second] = placePlates(cities, sizes, cityAt(180, 329, 2.5), VIEW, LIMITS);
    expect(second!.y).toBeGreaterThanOrEqual(first!.y + 18 + 4);
    expect(second!.y + 34).toBeLessThanOrEqual(329 + (2 - 0.95) * 44 * 2.5);
  });

  it('shows no plate before it is measured', () => {
    expect(placePlates([{ x: 24, y: 18 }], [null], cityAt(180, 300), VIEW, LIMITS)[0]!.opacity).toBe(0);
  });

  it('shows every city the camera can reach at the edges of the map', () => {
    const corner = clampCamera({ x: -99, y: 99, zoom: 1 }, VIEW);
    expect(placePlates([{ x: 12, y: 30 }], [SIZE], corner, VIEW, LIMITS)[0]!.opacity).toBe(1);
  });
});

describe('wrapName', () => {
  const ROOM = { start: 134, beside: Infinity, max: 174 };

  it('leaves a name that fits on one line', () => {
    expect(wrapName('[LOBO] Leonor', 12, ROOM)).toEqual({ text: '[LOBO] Leonor', width: 134 });
  });

  it('keeps every word of a long name, on two lines', () => {
    const { text } = wrapName('[MAGOS] Maximiliano de Alcântara', 12, ROOM);
    expect(text.split('\n')).toHaveLength(2);
    expect(text.replace('\n', ' ')).toBe('[MAGOS] Maximiliano de Alcântara');
  });

  it('narrows a name with a city two tiles away in its row', () => {
    const { text, width } = wrapName('[MAGOS] Maximiliano de Alcântara', 12, { ...ROOM, beside: 74 });
    expect(text).toBe('[MAGOS]\nMaximiliano\nde Alcântara');
    expect(width).toBeLessThan(88);
  });

  it('never ends a line in a particle', () => {
    expect(wrapName('[AUR] Beatriz de Alcântara', 12, { ...ROOM, start: 118 }).text).toBe(
      '[AUR] Beatriz\nde Alcântara',
    );
    expect(wrapName('Ana de', 12, ROOM).text).toBe('Ana de');
  });

  it('gives one word of 32 letters the most room, apart from the tag', () => {
    const word = 'W'.repeat(32);
    expect(wrapName(`[MAGOS] ${word}`, 12, ROOM)).toEqual({ text: `[MAGOS]\n${word}`, width: 174 });
  });
});

describe('tilesToNeighbour', () => {
  it('looks only at the same row, and not at the city itself', () => {
    const city = { x: 24, y: 18 };
    expect(tilesToNeighbour(city, [city, { x: 25, y: 19 }])).toBe(Infinity);
    expect(tilesToNeighbour(city, [city, { x: 30, y: 18 }, { x: 22, y: 18 }])).toBe(2);
  });
});
