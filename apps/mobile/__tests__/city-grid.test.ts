import { breakLines, measureCaption } from '../src/features/city/rendering/caption';
import {
  cityOrder,
  computeCityLayout,
  LOT,
  type CityPlot,
  type Plate,
  type Rect,
} from '../src/features/city/rendering/grid';
import { useCitySelectionStore } from '../src/features/city/state/citySelectionStore';

/** What each plot shows on its plate: a short name, one with the arrow, a countdown, nothing. */
const NAME: Plate = { width: 60, height: 20, tab: 0 };
/** The longest name on a narrow phone, with its level on a line of its own. */
const READY: Plate = { width: 86, height: 20, tab: 16 };
const TIMER: Plate = { width: 86, height: 40, tab: 0 };

const roster = (count: number, plate: (index: number) => Plate | null) =>
  Array.from({ length: count }, (_, index) => plate(index));

describe('cityOrder', () => {
  it('puts the palace in the middle of the second row, and its lot takes the place it left', () => {
    const { order, hasPalace } = cityOrder(18, 0);
    expect(hasPalace).toBe(true);
    expect(order[5]).toBe(0);
    expect(order[0]).toBe(5);
    expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 18 }, (_, i) => i));
  });

  it('leaves the lots as they come without a palace, or without a second row for it', () => {
    expect(cityOrder(3, -1)).toEqual({ order: [0, 1, 2], hasPalace: false });
    expect(cityOrder(5, 2)).toEqual({ order: [0, 1, 2, 3, 4], hasPalace: false });
    expect(cityOrder(6, 5)).toEqual({ order: [0, 1, 2, 3, 4, 5], hasPalace: true });
  });
});

describe('computeCityLayout', () => {
  const full = roster(18, (index) => [TIMER, READY, NAME][index % 3]!);
  const starter = roster(18, (index) => (index < 5 ? READY : null));
  const lay = (
    [width, visibleHeight]: readonly [number, number],
    plates: readonly (Plate | null)[] = full,
    hasPalace = true,
  ) => {
    // Tablets write larger, and the countdown beside the name.
    const scaled =
      width < 600
        ? plates
        : plates.map((plate) => plate && { width: plate.width * 1.8, height: 28, tab: plate.tab * 1.6 });
    const layout = computeCityLayout({
      width,
      visibleHeight,
      plates: scaled,
      hasPalace,
      gap: { rows: 12, wall: 4 },
      minTouchTarget: 44,
    })!;
    const rects = scaled.map((plate, index) => {
      const { plateX, plateTop } = layout.plots[index]!;
      return (
        plate && {
          left: plateX - plate.width / 2,
          top: plateTop - plate.tab,
          width: plate.width,
          height: plate.height + plate.tab,
        }
      );
    });
    return { ...layout, rects };
  };
  const has = ({ left, top, width, height }: Rect, x: number, y: number) =>
    x > left && x < left + width && y > top && y < top + height;
  const bottomOf = ({ top, height }: Rect) => top + height;
  /** The plot a finger opens: the last one with an area there. */
  const touched = (layout: { plots: { areas: Rect[] }[] }, x: number, y: number) =>
    layout.plots.findLastIndex(({ areas }) => areas.some((area) => has(area, x, y)));

  // The visible part of the scene, with and without the notice of a lost connection.
  const SCREENS = [
    [360, 581],
    [360, 526],
    [412, 697],
    [412, 642],
    [820, 964],
    [820, 909],
  ] as const;
  const CITIES = [
    ['full', full],
    ['starter', starter],
    ['all under way', roster(18, () => TIMER)],
  ] as const;
  const cases = SCREENS.flatMap((screen) =>
    CITIES.map(([name, plates]) => [`${screen[0]}x${screen[1]}, ${name}`, screen, plates] as const),
  );

  it('sets rows of four and three lots in turn, half a cell apart, on one step', () => {
    const { plots, step } = lay([400, 700], full, false);
    const rows = [...new Set(plots.map(({ base }) => base))];
    expect(rows).toHaveLength(5);
    rows.slice(1).forEach((base, row) => expect(base - rows[row]!).toBeCloseTo(step));
    const across = rows.map((row) => plots.filter(({ base }) => base === row).map(({ x }) => x));
    const [long, short] = [
      [50, 150, 250, 350],
      [100, 200, 300],
    ];
    expect(across).toEqual([long, short, long, short, long]);
  });

  it('stands the palace in the middle, larger, on the line of its row, with room beside it', () => {
    const { plots, plaza, picture } = lay([400, 700]);
    const [left, palace, right] = plots.slice(4, 7) as [CityPlot, CityPlot, CityPlot];
    expect([left.x, palace.x, right.x]).toEqual([85, 200, 315]);
    expect(palace.picture.width).toBe(picture * 1.25);
    expect(palace.base).toBe(left.base);
    expect(palace.picture.top + palace.picture.height * LOT.base).toBeCloseTo(palace.base);
    // The lots do not touch.
    expect(palace.x - left.x).toBeGreaterThan(
      (palace.picture.width + left.picture.width) * LOT.halfWidth,
    );
    expect(plaza).toMatchObject({ left: 100, width: 200, height: 200 });
    expect(plaza!.top + 100).toBeCloseTo(palace.picture.top + palace.picture.height * LOT.middle);
    expect(lay([400, 700], full, false).plaza).toBeNull();
  });

  it.each(cases)('shows every row and the whole wall without scrolling in %s', (_, screen, plates) => {
    const { picture, height, wall, plots, rects } = lay(screen, plates);
    expect(height).toBe(screen[1]);
    expect(wall.height).toBeCloseTo(screen[0] * 0.15);
    expect(bottomOf(wall)).toBeCloseTo(height);
    expect(picture).toBeGreaterThanOrEqual((screen[0] / 4) * 0.8);
    for (const [index, { base, picture: art }] of plots.entries()) {
      expect(art.top).toBeGreaterThanOrEqual(-1e-6);
      expect(base).toBeLessThanOrEqual(wall.top);
      const plate = rects[index];
      if (!plate) continue;
      expect(bottomOf(plate)).toBeLessThanOrEqual(wall.top);
      expect(plate.left).toBeGreaterThanOrEqual(0);
      expect(plate.left + plate.width).toBeLessThanOrEqual(screen[0]);
    }
  });

  it.each(cases)('keeps the plates off each other and off the buildings in front in %s', (_, screen, plates) => {
    const { rects, plots } = lay(screen, plates);
    rects.forEach((one, index) => {
      if (!one) return;
      rects.slice(index + 1).forEach((other) => {
        if (!other) return;
        const isApart =
          one.left + one.width <= other.left ||
          other.left + other.width <= one.left ||
          bottomOf(one) <= other.top ||
          bottomOf(other) <= one.top;
        expect(isApart).toBe(true);
      });
      // Down to a fifth of a picture, over the lots themselves never.
      for (const { base, picture } of plots) {
        if (base <= plots[index]!.base || picture.width > plots[index]!.picture.width) continue;
        expect(bottomOf(one)).toBeLessThanOrEqual(picture.top + picture.height * 0.2 + 1);
      }
    });
  });

  it.each(cases)('opens the plot under the finger on its lot, its building or its plate in %s', (_, screen, plates) => {
    const layout = lay(screen, plates);
    layout.plots.forEach(({ x, base, picture }, index) => {
      const side = picture.width;
      const middle = base - side * (LOT.base - LOT.middle);
      for (const [across, down] of [
        [0, 0],
        [0.8, 0],
        [-0.8, 0],
        [0, 0.9],
        [0.4, 0.4],
        [-0.4, 0.4],
        [0.45, 0.45],
        [-0.45, 0.45],
      ] as const) {
        const at = [
          x + across * side * LOT.halfWidth,
          middle + down * side * (LOT.base - LOT.middle),
        ] as const;
        // The spire of the palace rises over the inner corners of the two lots behind it.
        const isUnderSpire = plates[5] && index < 4 && has(layout.plots[5]!.picture, ...at);
        if (isUnderSpire) expect([index, 5]).toContain(touched(layout, ...at));
        else expect(touched(layout, ...at)).toBe(index);
      }
      const plate = layout.rects[index];
      if (!plate) return;
      for (const across of [0.02, 0.5, 0.98]) {
        for (const down of [0.04, 0.5, 0.96]) {
          expect(touched(layout, plate.left + across * plate.width, plate.top + down * plate.height)).toBe(
            index,
          );
        }
      }
      // The building, from low on the walls up to under the plates of the row behind it.
      expect(touched(layout, x, picture.top + side * 0.4)).toBe(index);
    });
  });

  it.each([...SCREENS, [320, 421.5] as const])(
    'gives every plot at least 44pt each way on %d x %d',
    (...screen) => {
      for (const { areas, base } of lay(screen).plots) {
        const own = areas.filter((area) => bottomOf(area) >= base - 20);
        const top = Math.min(...own.map((area) => area.top));
        expect(Math.min(...own.map(({ width }) => width))).toBeGreaterThanOrEqual(44);
        expect(Math.max(...own.map(bottomOf)) - top).toBeGreaterThanOrEqual(44);
      }
    },
  );

  it('runs a street from the lots of each row to the next, and the last one to the gate', () => {
    const { streets, step, plots, gateRoad, wall, picture } = lay([400, 700]);
    expect(streets.map(({ kind }) => kind)).toEqual(['a', 'b', 'a', 'b']);
    const middle = (index: number) => plots[index]!.base - picture * (LOT.base - LOT.middle);
    [0, 4, 7, 11].forEach((first, row) => {
      const { left, top, width, height } = streets[row]!.rect;
      expect([left, width, height]).toEqual([0, 400, step]);
      expect(top).toBeCloseTo(middle(first));
    });
    expect(gateRoad).toMatchObject({ left: 150, width: 100 });
    expect(gateRoad.top).toBeCloseTo(middle(14));
    expect(bottomOf(gateRoad)).toBeGreaterThan(wall.top);
    expect(bottomOf(gateRoad)).toBeLessThan(bottomOf(wall));
  });

  it('plants the ends of the short rows, on the line of their lots', () => {
    const { edges, plots, picture } = lay([400, 700]);
    expect(edges.map(({ side }) => side)).toEqual(['left', 'right', 'left', 'right']);
    for (const { side, rect } of edges) {
      expect(rect).toMatchObject({ width: picture / 2, height: picture });
      expect(side === 'left' ? rect.left : rect.left + rect.width).toBe(side === 'left' ? 0 : 400);
    }
    expect(edges[0]!.rect.top).toBeCloseTo(plots[4]!.picture.top);
    expect(edges[2]!.rect.top).toBeCloseTo(plots[11]!.picture.top);
  });

  it.each([0, 1, 4, 6, 7, 16, 18, 19, 25, 60])('takes any number of lots: %d', (count) => {
    const { plots, groves, streets, wall, height } = lay(
      [412, 697],
      roster(count, () => NAME),
      count > 5,
    );
    expect(plots).toHaveLength(count);
    const cells = plots.length + groves.length;
    // Whole rows of 4 and 3.
    expect([0, 4]).toContain(cells % 7);
    const rows = Math.floor(cells / 7) * 2 + (cells % 7 === 4 ? 1 : 0);
    expect(streets).toHaveLength(Math.max(0, rows - 1));
    expect(bottomOf(wall)).toBeCloseTo(height);
    for (const { top, height: side } of groves) {
      expect(top + side * LOT.base).toBeCloseTo(plots.at(-1)!.base);
    }
  });

  it('scrolls the largest pictures, with the wall at the end, when the city outgrows the screen', () => {
    const { picture, height, wall, rects } = lay([360, 300]);
    expect(picture).toBe(95);
    expect(height).toBeGreaterThan(300);
    expect(bottomOf(wall)).toBeCloseTo(height);
    expect(bottomOf(rects.at(-1)!)).toBeLessThanOrEqual(wall.top);
  });

  it('scrolls a small screen when plates would cover the buildings in front, and only then', () => {
    const small = [320, 421.5] as const;
    const busy = lay(small);
    expect(busy).toMatchObject({ scrolls: true, picture: 84 });
    expect(busy.height).toBeGreaterThan(421.5);
    expect(bottomOf(busy.wall)).toBeCloseTo(busy.height);
    // Open rows: no plate reaches the pictures in front.
    expect(busy.step).toBeGreaterThanOrEqual(84 * (LOT.base - 0.12) + 40);

    const quiet = lay(small, starter);
    expect(quiet).toMatchObject({ scrolls: false, height: 421.5 });
    expect(quiet.picture).toBeGreaterThanOrEqual(64);
  });

  it.each(cases)('keeps the rows apart by the size of the pictures in %s', (_, screen, plates) => {
    const { step, picture, scrolls } = lay(screen, plates);
    expect(scrolls).toBe(false);
    expect(step).toBeGreaterThanOrEqual(Math.floor(picture * 0.88));
  });

  it('moves the plates behind the palace out of the way of its tower', () => {
    const row = (first: Plate, second: Plate) => [first, second, ...roster(16, () => NAME)];
    const shift = (plates: (Plate | null)[], hasPalace = true) => {
      const { plots, rects } = lay([360, 581], plates, hasPalace);
      expect(rects[0]!.left + rects[0]!.width).toBeLessThan(rects[1]!.left);
      expect(plots[0]!.plateX).toBe(plots[0]!.x);
      return plots[1]!.plateX - plots[1]!.x;
    };
    // As far as it is let, less beside a wide neighbour, and not at all without a tower.
    expect(shift(row(NAME, TIMER))).toBeCloseTo(-13);
    expect(shift(row({ ...NAME, width: 74 }, TIMER))).toBeCloseTo(-6);
    expect(shift(row(TIMER, TIMER))).toBeCloseTo(0);
    expect(shift(row(NAME, TIMER), false)).toBe(0);
    // The other side is its mirror, arrow included.
    const { plots } = lay([360, 581], [NAME, TIMER, TIMER, ...roster(15, () => NAME)]);
    expect(plots[2]!.plateX - plots[2]!.x).toBeCloseTo(plots[1]!.x - plots[1]!.plateX);
    expect(plots.slice(0, 4).map(({ arrowSide }) => arrowSide)).toEqual([
      'right',
      'left',
      'right',
      'right',
    ]);
  });

  it('has nothing to draw before the frame is measured', () => {
    const input = { plates: full, hasPalace: true, gap: { rows: 12, wall: 4 }, minTouchTarget: 44 };
    expect(computeCityLayout({ ...input, width: 0, visibleHeight: 581 })).toBeNull();
    expect(computeCityLayout({ ...input, width: 360, visibleHeight: 0 })).toBeNull();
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
    expect(breakLines(['Fazenda 1'], 12, 82)).toEqual(['Fazenda 1']);
    expect(breakLines(['Oficina', 'de', 'cerco 1'], 12, 82)).toEqual(['Oficina de', 'cerco 1']);
    expect(breakLines(['Oficina', 'de', 'cerco 1'], 24, 82)).toEqual(['Oficina', 'de', 'cerco 1']);
    expect(breakLines(['Marketplace 2'], 12, 76)).toEqual(['Marketplace 2']);
    for (const [name, text] of [
      ['Torre de vigia', 'Torre de\nvigia 12'],
      ['Lumber mill', 'Lumber\nmill 12'],
    ] as const) {
      expect(measureCaption(name, 12, null, { ...metrics, width: 68 }).text).toBe(text);
    }
  });

  it('gives a name one line or two, and the countdown one of its own', () => {
    expect(measureCaption('Fazenda', 1, null, metrics)).toMatchObject({ height: 20, text: 'Fazenda 1' });
    expect(measureCaption('Oficina de cerco', 1, null, metrics)).toMatchObject({
      height: 36,
      text: 'Oficina de\ncerco 1',
    });
    expect(measureCaption('Fazenda', 1, '00:00:00', metrics)).toMatchObject({
      height: 40,
      text: 'Fazenda 1',
      isInline: false,
    });
  });

  it('writes a long word smaller, down to 11pt, and then puts the level above it', () => {
    // A 320pt phone: a plot of 80, less the ground between plates and their padding.
    const narrow = { ...metrics, width: 68 };
    for (const name of ['Warehouse', 'Aserradero']) {
      const caption = measureCaption(name, 2, null, narrow);
      expect(caption).toMatchObject({ height: 20, text: `${name} 2`, isLevelApart: false });
      expect(caption.scale * 12).toBeCloseTo(11);
      expect(caption.width).toBeLessThanOrEqual(70);
    }
    for (const name of ['Watchtower', 'Marketplace']) {
      const caption = measureCaption(name, 2, null, narrow);
      expect(caption).toMatchObject({ height: 20, text: name, isLevelApart: true });
      expect(caption.scale * 12).toBeGreaterThanOrEqual(11);
      expect(caption.width).toBeLessThanOrEqual(68);
    }
    expect(measureCaption('Fazenda', 1, null, narrow).scale).toBe(1);
  });

  it.each([1, 1.3, 1.6, 2])('fits every kind of name with letters enlarged %d times', (factor) => {
    for (const width of [68, 78, 91]) {
      for (const name of ['Marketplace', 'Oficina de cerco', 'Fazenda', 'Taller de asedio']) {
        const text = { size: 12 * factor, lineHeight: 16 * factor };
        const caption = measureCaption(name, 3, null, { ...metrics, width, text });
        expect(caption.scale * text.size).toBeGreaterThanOrEqual(11 - 1e-6);
        expect(caption.width).toBeLessThanOrEqual(width + 2);
        expect(caption.text.split('\n').length).toBeLessThanOrEqual(2);
      }
    }
  });

  it('puts the countdown beside the name on a wide plot', () => {
    expect(measureCaption('Fazenda', 1, '00:00:00', { ...metrics, width: 200 })).toMatchObject({
      height: 24,
      text: 'Fazenda 1',
      isInline: true,
    });
  });

  it('knows how much of the plate its text and its countdown take', () => {
    const name = measureCaption('Fazenda', 1, null, metrics);
    expect(name.contentWidth).toBe(name.width);
    const timer = measureCaption('Fazenda', 1, '00:00:00', metrics);
    expect(timer.contentWidth).toBeGreaterThan(timer.width);
    const inline = measureCaption('Fazenda', 1, '00:00:00', { ...metrics, width: 200 });
    expect(inline.contentWidth).toBeCloseTo(inline.width + 8 + timer.contentWidth);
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
