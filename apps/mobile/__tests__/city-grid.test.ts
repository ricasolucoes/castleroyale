import { breakLines, measureCaption } from '../src/features/city/rendering/caption';
import { computeCityLayout, computeSlotLayout, LOT } from '../src/features/city/rendering/grid';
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

describe('computeCityLayout', () => {
  /** A 360pt phone with 18 plots: a name with a timer, two lines, and a last row with no name. */
  const phone = {
    visibleHeight: 581,
    width: 90,
    captions: [40, 20, 40, 36, 0],
    gap: 12,
    wallHeight: 90,
    minTouchTarget: 44,
  };
  const total = ({ rowHeights }: { rowHeights: number[] }) =>
    rowHeights.reduce((sum, height) => sum + height, 0);

  it('draws the picture at its widest when the rows have room', () => {
    const layout = computeCityLayout(phone);
    expect(layout.picture).toBe(95);
    expect(new Set(layout.rowHeights.slice(0, -1)).size).toBe(1);
    // A last row with no name ends with its lots.
    expect(layout.rowHeights.at(-1)).toBe(Math.ceil(95 * LOT.base));
    expect(total(layout)).toBeLessThanOrEqual(581);
  });

  it.each([420, 421.5, 480, 526, 550.3, 581, 695, 900])(
    'keeps every row and name inside a visible height of %d',
    (visibleHeight) => {
      const { picture, rowHeights } = computeCityLayout({ ...phone, visibleHeight });
      expect(total({ rowHeights })).toBeLessThanOrEqual(visibleHeight);
      expect(picture).toBeLessThanOrEqual(95);
      phone.captions.forEach((caption, row) => {
        // The name covers a tenth of the picture at most, less the point of rounding.
        expect(rowHeights[row]! - caption).toBeGreaterThanOrEqual(picture * (LOT.base - 0.1) - 1);
      });
    },
  );

  // A starter city: names in two rows, then only empty lots.
  it.each([
    [320, 421.5],
    [360, 421],
    [360, 581],
    [412, 695],
    [600, 726],
    [820, 911],
    [820, 966],
  ])('keeps the whole lot of a row with no names in its own row, on %d x %d', (screen, visibleHeight) => {
    const names = screen >= 600 ? 28 : 20;
    const layout = computeCityLayout({
      ...phone,
      visibleHeight,
      width: screen / 4,
      wallHeight: (screen * 424) / 1640,
      captions: [names, names, 0, 0, 0],
    });
    for (const height of layout.rowHeights) {
      expect(height).toBeGreaterThanOrEqual(layout.picture * LOT.base);
    }
    expect(total(layout)).toBeLessThanOrEqual(visibleHeight);
  });

  it('takes height from the rows with short names before it shrinks the picture', () => {
    const { picture, rowHeights } = computeCityLayout({ ...phone, visibleHeight: 526, wallHeight: 0 });
    expect(picture).toBeGreaterThanOrEqual(88);
    expect(rowHeights[1]!).toBeLessThan(rowHeights[0]!);
  });

  it('shows the wall only in what the lots leave, down to the bottom edge', () => {
    const at = (visibleHeight: number) => {
      const layout = computeCityLayout({ ...phone, visibleHeight });
      return { ...layout, end: total(layout) };
    };
    // No room, then only its top, then all of it.
    expect(at(581).wallTop).toBeNull();
    // The names climb over the corner of the lots for it.
    const cut = at(620);
    expect(cut.rowHeights[0]!).toBeLessThan(95 * LOT.base + 40);
    expect(620 - cut.wallTop!).toBeGreaterThanOrEqual(phone.wallHeight / 2);
    expect(cut.wallTop).toBeGreaterThanOrEqual(cut.end);
    expect(620 - cut.wallTop!).toBeLessThan(phone.wallHeight);
    const whole = at(900);
    expect(whole.wallTop).toBe(900 - phone.wallHeight);
    expect(whole.wallTop!).toBeGreaterThanOrEqual(whole.end);
  });

  it('opens the rows only with what the whole wall leaves over', () => {
    const roomy = Math.ceil(95 * LOT.base + 40);
    expect(computeCityLayout({ ...phone, visibleHeight: 660 }).rowHeights[0]).toBe(roomy);
    expect(computeCityLayout({ ...phone, visibleHeight: 2000 }).rowHeights[0]).toBe(roomy + 12);
  });

  it('scrolls with full pictures and no wall when the city outgrows the screen', () => {
    const layout = computeCityLayout({ ...phone, captions: Array<number>(10).fill(20) });
    expect(layout.picture).toBe(95);
    expect(layout.wallTop).toBeNull();
    expect(total(layout)).toBeGreaterThan(581);
  });

  it('has nothing to draw before the frame is measured, nor for an empty roster', () => {
    const nothing = { picture: 0, rowHeights: [], wallTop: null };
    expect(computeCityLayout({ ...phone, visibleHeight: 0 })).toEqual(nothing);
    expect(computeCityLayout({ ...phone, width: 0 })).toEqual(nothing);
    expect(computeCityLayout({ ...phone, captions: [] })).toEqual(nothing);
  });
});

describe('measureCaption', () => {
  const metrics = {
    width: 78,
    gap: 8,
    padding: 4,
    text: { size: 12, lineHeight: 16 },
    timer: { size: 16, lineHeight: 20 },
  };

  it('breaks between words, and never leaves the level alone', () => {
    expect(breakLines('1 Fazenda', 12, 82)).toEqual(['1 Fazenda']);
    expect(breakLines('1 Oficina de cerco', 12, 82)).toEqual(['1 Oficina de', 'cerco']);
    expect(breakLines('1 Oficina de cerco', 24, 82)).toEqual(['1 Oficina', 'de', 'cerco']);
    expect(breakLines('2 Marketplace', 12, 76)).toEqual(['2 Marketplace']);
  });

  it('gives a name one line or two, and the countdown one of its own', () => {
    expect(measureCaption('1 Fazenda', null, metrics)).toMatchObject({ height: 20, text: '1 Fazenda' });
    expect(measureCaption('1 Oficina de cerco', null, metrics)).toMatchObject({
      height: 36,
      text: '1 Oficina de\ncerco',
    });
    expect(measureCaption('1 Fazenda', '00:00:00', metrics)).toMatchObject({
      height: 40,
      text: '1 Fazenda',
      isInline: false,
    });
  });

  it('writes a long word smaller, down to 11pt, and then puts the level above it', () => {
    // A 320pt phone: a plot of 80, less the ground between plates and their padding.
    const narrow = { ...metrics, width: 68 };
    for (const name of ['2 Warehouse', '3 Aserradero']) {
      const caption = measureCaption(name, null, narrow);
      expect(caption).toMatchObject({ height: 20, text: name, isLevelApart: false });
      expect(caption.scale * 12).toBeCloseTo(11);
      expect(caption.width).toBeLessThanOrEqual(70);
    }
    for (const name of ['1 Watchtower', '2 Marketplace']) {
      const caption = measureCaption(name, null, narrow);
      expect(caption).toMatchObject({ height: 20, text: name.slice(2), isLevelApart: true });
      expect(caption.scale * 12).toBeGreaterThanOrEqual(11);
      expect(caption.width).toBeLessThanOrEqual(68);
    }
    expect(measureCaption('1 Fazenda', null, narrow).scale).toBe(1);
  });

  it.each([1, 1.3, 1.6, 2])('fits every kind of name with letters enlarged %d times', (factor) => {
    for (const width of [68, 78, 91]) {
      for (const name of ['2 Marketplace', '1 Oficina de cerco', '1 Fazenda', '3 Taller de asedio']) {
        const text = { size: 12 * factor, lineHeight: 16 * factor };
        const caption = measureCaption(name, null, { ...metrics, width, text });
        expect(caption.scale * text.size).toBeGreaterThanOrEqual(11 - 1e-6);
        expect(caption.width).toBeLessThanOrEqual(width + 2);
        expect(caption.text.split('\n').length).toBeLessThanOrEqual(2);
      }
    }
  });

  it('puts the countdown beside the name on a wide plot', () => {
    expect(measureCaption('1 Fazenda', '00:00:00', { ...metrics, width: 200 })).toMatchObject({
      height: 24,
      text: '1 Fazenda',
      isInline: true,
    });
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
