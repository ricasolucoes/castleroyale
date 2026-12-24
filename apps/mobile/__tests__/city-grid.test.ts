import { computePictureLift, computePlotHeight, computeSlotLayout } from '../src/features/city/rendering/grid';
import { useCitySelectionStore } from '../src/features/city/state/citySelectionStore';

describe('computeSlotLayout', () => {
  it('fills a 390pt frame edge-to-edge at the base tile unit', () => {
    expect(computeSlotLayout(390, 18, 48, 44)).toEqual({ columns: 8, tileSize: 48.75, rows: 3 });
  });

  it('decrements columns to keep the touch area at or above the 44pt floor', () => {
    expect(computeSlotLayout(100, 18, 32, 44)).toEqual({ columns: 2, tileSize: 50, rows: 9 });
  });

  it('never drops below one column even when the floor cannot be met', () => {
    expect(computeSlotLayout(40, 5, 48, 44)).toEqual({ columns: 1, tileSize: 40, rows: 5 });
  });

  it('does not crash or divide by zero on the pre-measurement frame', () => {
    expect(computeSlotLayout(0, 18, 48, 44)).toEqual({ columns: 1, tileSize: 0, rows: 18 });
  });

  it('returns zero rows for an empty roster', () => {
    expect(computeSlotLayout(390, 0, 48, 44)).toMatchObject({ rows: 0 });
  });

  it('is count-agnostic: no slot total is hardcoded', () => {
    expect(computeSlotLayout(390, 40, 48, 44)).toMatchObject({ rows: 5 });
  });
});

describe('computePlotHeight', () => {
  /** A 360pt phone with 18 plots; the picture is 86pt wide. */
  const phone = {
    visibleHeight: 550,
    rows: 5,
    width: 90,
    inset: 4,
    captionHeight: 20,
    slack: 4,
    minTouchTarget: 44,
  };
  const TALLEST = 90 + 20 + 4;
  const LOWEST = 86 * 0.7 + 4 + 20;

  it('shares the visible height exactly between the rows', () => {
    expect(computePlotHeight(phone)).toBe(110);
  });

  it.each([499.99, 500.01, 512.7272, 523.6364, 548.5])(
    'never adds up to more than a visible height of %d',
    (visibleHeight) => {
      const height = computePlotHeight({ ...phone, visibleHeight });
      expect(height * phone.rows).toBeLessThanOrEqual(visibleHeight);
      // What rounding leaves over is under a point a row.
      expect(height * phone.rows).toBeGreaterThan(visibleHeight - phone.rows);
    },
  );

  it('stops at a square picture over the name, and leaves the rest to the ground', () => {
    expect(computePlotHeight({ ...phone, visibleHeight: 2000 })).toBe(TALLEST);
    expect(computePlotHeight({ ...phone, rows: 1 })).toBe(TALLEST);
  });

  it('goes back to a square, scrolling plot under the lowest picture', () => {
    const lowest = Math.floor(LOWEST);
    expect(computePlotHeight({ ...phone, visibleHeight: lowest * 5 })).toBe(lowest);
    const visibleHeight = lowest * 5 - 1;
    const height = computePlotHeight({ ...phone, visibleHeight });
    expect(height).toBe(90);
    expect(height * phone.rows).toBeGreaterThan(visibleHeight);
  });

  // The lowest pictures ask for 84.2 and 134.2, which is all these screens give.
  it.each([
    ['360x640', { visibleHeight: 421, width: 90, captionHeight: 20 }, 84],
    ['600x960 without a connection', { visibleHeight: 674, width: 150, captionHeight: 28 }, 134],
  ])('fits %s without scrolling', (_, screen, expected) => {
    const height = computePlotHeight({ ...phone, ...screen });
    expect(height).toBe(expected);
    expect(height * phone.rows).toBeLessThanOrEqual(screen.visibleHeight);
  });

  it('scrolls when there are many plots', () => {
    const { rows } = computeSlotLayout(360, 60, 90, 44);
    expect(computePlotHeight({ ...phone, rows })).toBe(90);
  });

  it('keeps the lowest picture above a name the player enlarged', () => {
    const height = computePlotHeight({ ...phone, visibleHeight: 300, captionHeight: 52 });
    expect(height).toBe(Math.floor(86 * 0.7 + 4 + 52));
  });

  it('never goes under the touch target', () => {
    const narrow = { ...phone, width: 44, captionHeight: 0 };
    expect(computePlotHeight({ ...narrow, visibleHeight: 44 * 5 })).toBe(44);
    expect(computePlotHeight({ ...narrow, visibleHeight: 40 * 5 })).toBe(44);
  });

  it('has no height before the frame is measured, nor for an empty roster', () => {
    expect(computePlotHeight({ ...phone, visibleHeight: 0 })).toBe(0);
    expect(computePlotHeight({ ...phone, width: 0 })).toBe(0);
    expect(computePlotHeight({ ...phone, rows: 0 })).toBe(0);
  });
});

describe('computePictureLift', () => {
  /** A building from 20 to 80 in an art 100 tall. */
  const art = { artHeight: 100, room: 100, top: 0.2, base: 0.8, margin: 4 };

  it.each([100, 90, 80])('leaves a building that ends inside a room of %d where it is', (room) => {
    expect(computePictureLift({ ...art, room })).toBe(0);
  });

  it('goes up only until the building stands on the name', () => {
    expect(computePictureLift({ ...art, room: 70 })).toBeCloseTo(10);
  });

  it('stops at the margin, and never cuts the top of the building', () => {
    expect(computePictureLift({ ...art, room: 40 })).toBeCloseTo(16);
    expect(computePictureLift({ ...art, room: 40, top: 0.03 })).toBe(0);
    expect(computePictureLift({ ...art, room: 40, top: 0, base: 1 })).toBe(0);
  });
});

describe('useCitySelectionStore', () => {
  beforeEach(() => {
    useCitySelectionStore.setState({ selectedSlot: null });
  });

  it('starts with no selection', () => {
    expect(useCitySelectionStore.getState().selectedSlot).toBeNull();
  });

  it('selects a slot by id', () => {
    useCitySelectionStore.getState().selectSlot('plot_07');
    expect(useCitySelectionStore.getState().selectedSlot).toBe('plot_07');
  });

  it('clears the selection back to null', () => {
    useCitySelectionStore.getState().selectSlot('plot_07');
    useCitySelectionStore.getState().clearSelection();
    expect(useCitySelectionStore.getState().selectedSlot).toBeNull();
  });
});
