/**
 * Where the plot of land is inside every picture, as shares of its side. All of
 * `assets/city/buildings` and `lot_empty.png` come out of one camera, so one set
 * of numbers serves them all.
 */
export const LOT = {
  /** The corner nearest the player. */
  base: 0.92,
  middle: 0.643,
  halfWidth: 0.451,
} as const;

/** Height of the lot's lozenge over its width. */
export const LOT_FLATTENING = (LOT.base - LOT.middle) / LOT.halfWidth;

/** Height over width of `city_wall.png`, which is as wide as the scene. */
export const WALL_RATIO = 246 / 1640;

/**
 * Lots in the first row, and in every other one after it. The rows between have one
 * less, half a cell to the side: more lots across turn the city into a sheet of icons.
 */
export const LOTS_ACROSS = 4;

/** The middle of the second row, where the palace stands whatever its own lot is. */
const PALACE_CELL = LOTS_ACROSS + 1;

/** Side of the palace's picture over the others. */
const PALACE_SCALE = 1.25;

/**
 * How far the two lots beside the palace step aside, in cells, and at the most the two
 * plates behind it.
 */
const PALACE_ASIDE = 0.15;

/**
 * Side of the largest picture over the cell: the air beside two lots overlaps, and
 * the lots themselves stay apart.
 */
const MAX_PICTURE = 1.06;

/** Smallest picture, in cells, before the scene scrolls. */
const MIN_PICTURE = 0.8;

/** Least step between rows, in pictures: closer, a tall building stands on the lots behind. */
const MIN_STEP = 0.88;

/** How far a plate climbs over its own lot's near corner, as a share of the picture. */
const PLATE_CLIMB = 0.12;

/**
 * How far a plate may come down beside the roofs of the row in front of it, as a share
 * of the picture: that high, there is little more than a spire or a chimney.
 */
const INTERLOCK = 0.2;

/**
 * Half of what answers to a touch above a lot, as shares of the picture: its building,
 * and the spire, all there is in the highest part of a picture and over the plates of
 * the row behind.
 */
const ROOF = 0.3;
const SPIRE = 0.1;
const SPIRE_HEIGHT = 0.15;

/** Half of the palace's tower at the height of the plates behind it. */
const TOWER = 0.2;

/** Between two plates, and between one and the tower, in points. */
const PLATE_AIR = 4;

export type Rect = { left: number; top: number; width: number; height: number };

/** The plate under a building, as it is measured before it is drawn. */
export type Plate = {
  width: number;
  height: number;
  /** What stands on top of it, over the lot: a level on its own line. */
  tab: number;
};

export type CityPlot = {
  /** Middle of the lot, across the scene. */
  x: number;
  /** The lot's near corner. */
  base: number;
  /** The square picture. */
  picture: Rect;
  /** Middle and top of the plate. Beside the palace's tower it is not under its lot's middle. */
  plateX: number;
  plateTop: number;
  /** The corner of the lot for the arrow, away from the tower. */
  arrowSide: 'left' | 'right';
  /** What answers to a touch, in the scene. A later plot is over an earlier one. */
  areas: Rect[];
};

export type CityLayoutInput = {
  width: number;
  /** Measured height of the scrolling area, or 0 before it is known. */
  visibleHeight: number;
  /** In the order of the screen, as `cityOrder` gives it. `null` in an empty lot. */
  plates: readonly (Plate | null)[];
  hasPalace: boolean;
  /** Most ground left between a plate and the row under it, and least before the wall. */
  gap: { rows: number; wall: number };
  minTouchTarget: number;
};

export type CityLayout = {
  /** Side of the square picture, the palace aside. */
  picture: number;
  /** From one row to the next. */
  step: number;
  /** Not all of it fits in sight. */
  scrolls: boolean;
  /** Of the whole scene. */
  height: number;
  plots: CityPlot[];
  /** Index of the first plot of each row. */
  rowStarts: number[];
  /** Pictures for the cells the last row has over. */
  groves: Rect[];
  /** Pictures for the half cells at the ends of the short rows. */
  edges: { side: 'left' | 'right'; rect: Rect }[];
  /** One per gap between rows, `a` out of a long row and `b` out of a short one. */
  streets: { kind: 'a' | 'b'; rect: Rect }[];
  plaza: Rect | null;
  gateRoad: Rect;
  wall: Rect;
};

type Cell = { row: number; column: number };

/** Every cell of the rows that `count` lots take, the last row whole. */
function cellsFor(count: number): Cell[] {
  const cells: Cell[] = [];
  for (let row = 0; cells.length < count; row += 1) {
    for (let column = 0; column < LOTS_ACROSS - (row % 2); column += 1) cells.push({ row, column });
  }
  return cells;
}

/**
 * Indexes of the lots in the order of the screen, from the top down. The palace trades
 * places with the lot of the middle; only on the screen, never in the data.
 */
export function cityOrder(
  count: number,
  palaceIndex: number,
): { order: number[]; hasPalace: boolean } {
  const order = Array.from({ length: count }, (_, index) => index);
  const hasPalace = palaceIndex >= 0 && count > PALACE_CELL;
  if (hasPalace) {
    order[palaceIndex] = PALACE_CELL;
    order[PALACE_CELL] = palaceIndex;
  }
  return { order, hasPalace };
}

const square = (x: number, base: number, side: number): Rect => ({
  left: x - side / 2,
  top: base - side * LOT.base,
  width: side,
  height: side,
});

const lozengeHeight = (side: number) => 2 * side * (LOT.base - LOT.middle);

/**
 * The part of a building above its lot, less the plates of the row behind it, which
 * are drawn over it: above them only the spire, between them what they leave.
 */
function roofAreas(x: number, side: number, bottom: number, top: number, behind: Rect[]): Rect[] {
  const beside = behind.filter(
    (plate) => plate.left < x + side * ROOF && plate.left + plate.width > x - side * ROOF,
  );
  const clamp = (y: number) => Math.min(bottom, Math.max(top, y));
  const platesTop = clamp(Math.min(bottom, ...beside.map((plate) => plate.top)));
  const platesBottom = clamp(Math.max(top, ...beside.map((plate) => plate.top + plate.height)));
  const shoulder = clamp(top + side * SPIRE_HEIGHT);
  const isLeft = (plate: Rect) => plate.left + plate.width / 2 < x;
  const from = Math.max(...beside.filter(isLeft).map((plate) => plate.left + plate.width));
  const to = Math.min(...beside.filter((plate) => !isLeft(plate)).map((plate) => plate.left));

  // From one height to the next, as wide as the building is there and as the plates leave it.
  const heights = [top, shoulder, platesTop, platesBottom, bottom].sort((a, b) => a - b);
  return heights.slice(1).flatMap((end, index) => {
    const start = heights[index]!;
    const isBetweenPlates = start >= platesTop && end <= platesBottom;
    const isSpire = end <= shoulder || (beside.length > 0 && end <= platesTop);
    const half = side * (isSpire ? SPIRE : ROOF);
    const left = isBetweenPlates ? Math.max(x - half, from) : x - half;
    const right = isBetweenPlates ? Math.min(x + half, to) : x + half;
    return end > start && right > left
      ? [{ left, top: start, width: right - left, height: end - start }]
      : [];
  });
}

/**
 * The village: rows of four and three lots in turn, all the same step apart, streets
 * from row to row and the whole wall at the end.
 *
 * The picture is the largest that leaves every row and the wall in sight. For it the
 * rows interlock: a building rises between the plates of the row behind. What is left
 * over then opens the rows. Where that takes a picture under the smallest, the scene
 * scrolls, with the largest one and open rows, and the wall ends it.
 */
export function computeCityLayout({
  width,
  visibleHeight,
  plates,
  hasPalace,
  gap,
  minTouchTarget,
}: CityLayoutInput): CityLayout | null {
  if (width <= 0 || visibleHeight <= 0) return null;

  const cell = width / LOTS_ACROSS;
  const cells = cellsFor(plates.length);
  const last = cells.at(-1)?.row ?? 0;
  const tallestIn = (isWanted: (row: number) => boolean) =>
    Math.max(0, ...plates.map((plate, index) => (isWanted(cells[index]!.row) ? (plate?.height ?? 0) : 0)));
  const tallest = tallestIn((row) => row < last);
  const lastPlate = tallestIn((row) => row === last);
  const wallHeight = width * WALL_RATIO;

  const climb = lastPlate > 0 ? PLATE_CLIMB : 0;
  const foot = (picture: number) => Math.max(0, lastPlate - picture * climb);
  const room = visibleHeight - wallHeight - gap.wall;

  const widest = Math.floor(cell * MAX_PICTURE);
  const fitted = Math.min(
    widest,
    Math.floor((room - lastPlate) / (LOT.base - climb + last * MIN_STEP)),
    Math.floor(
      (room - lastPlate - last * tallest) /
        (LOT.base - climb + last * (LOT.base - PLATE_CLIMB - INTERLOCK)),
    ),
  );
  const scrolls = fitted < Math.max(cell * MIN_PICTURE, Math.min(cell, minTouchTarget));
  const picture = scrolls ? widest : fitted;
  const roomy = Math.ceil(picture * (LOT.base - PLATE_CLIMB) + tallest + gap.rows);
  // Whole points: a fraction rounded up in each row would scroll by a pixel.
  const step =
    scrolls || last === 0
      ? roomy
      : Math.min(roomy, Math.floor((room - picture * LOT.base - foot(picture)) / last));

  const baseOf = (row: number) => picture * LOT.base + row * step;
  const middleOf = (row: number) => baseOf(row) - picture * (LOT.base - LOT.middle);
  const end = baseOf(last) + foot(picture);
  const height = Math.max(visibleHeight, end + gap.wall + wallHeight);
  const wallTop = height - wallHeight;

  const xOf = ({ row, column }: Cell) => {
    const aside = hasPalace && row === 1 ? (column - 1) * PALACE_ASIDE : 0;
    return (column + 0.5 + (row % 2) / 2 + aside) * cell;
  };
  const sideOf = (index: number) =>
    hasPalace && index === PALACE_CELL ? picture * PALACE_SCALE : picture;

  /** Between the plates of a row and the lots of the next. */
  const borderAfter = (row: number) =>
    row === last
      ? Math.max(end, baseOf(last))
      : (baseOf(row) - picture * PLATE_CLIMB + tallest + baseOf(row + 1) - lozengeHeight(picture)) / 2;

  /** Which way a plate gives way to the tower: only the two behind it do. */
  const wayOut = (index: number) => {
    if (!hasPalace || cells[index]!.row !== 0) return 0;
    if (index === LOTS_ACROSS / 2 - 1) return -1;
    return index === LOTS_ACROSS / 2 ? 1 : 0;
  };
  const plateXOf = (index: number) => {
    const x = xOf(cells[index]!);
    const way = wayOut(index);
    const plate = plates[index];
    if (way === 0 || !plate) return x;
    const top = baseOf(1) - picture * PALACE_SCALE * LOT.base;
    if (baseOf(0) - picture * PLATE_CLIMB + plate.height <= top) return x;
    const tower = picture * PALACE_SCALE * TOWER;
    const wanted = plate.width / 2 + PLATE_AIR + tower - cell / 2;
    const beside = plates[index + way]?.width ?? 0;
    const free = cell - (plate.width + beside) / 2 - PLATE_AIR;
    return x + way * Math.max(0, Math.min(wanted, free, cell * PALACE_ASIDE));
  };

  const plateRects = plates.map((plate, index): Rect | null => {
    if (plate === null) return null;
    const { row } = cells[index]!;
    return {
      left: plateXOf(index) - plate.width / 2,
      top: baseOf(row) - picture * PLATE_CLIMB - plate.tab,
      width: plate.width,
      height: plate.height + plate.tab,
    };
  });

  /** Halfway to the lot beside this one, or half a cell at the end of a row. */
  const sideBorder = (index: number, direction: -1 | 1) => {
    const x = xOf(cells[index]!);
    const other = cells[index + direction];
    if (other?.row !== cells[index]!.row) return x + (direction * cell) / 2;
    const reach = (sideOf(index) - sideOf(index + direction)) * LOT.halfWidth;
    return (x + xOf(other) + direction * reach) / 2;
  };

  /** The same border at the height of the plates, where one may stand past it. */
  const plateBorder = (index: number, direction: -1 | 1) => {
    const border = sideBorder(index, direction);
    const isSameRow = cells[index + direction]?.row === cells[index]!.row;
    const own = plateRects[index];
    const other = isSameRow ? plateRects[index + direction] : null;
    const [before, after] = direction === 1 ? [own, other] : [other, own];
    return Math.min(
      after ? after.left : Infinity,
      Math.max(before ? before.left + before.width : -Infinity, border),
    );
  };

  const plots = plates.map((plate, index): CityPlot => {
    const place = cells[index]!;
    const x = xOf(place);
    const base = baseOf(place.row);
    const side = sideOf(index);
    const art = square(x, base, side);
    const top = place.row === 0 ? base - lozengeHeight(side) : borderAfter(place.row - 1);
    const bottom = borderAfter(place.row);
    const [left, right] = [sideBorder(index, -1), sideBorder(index, 1)];
    const [plateLeft, plateRight] = [plateBorder(index, -1), plateBorder(index, 1)];
    const plateTop = base - picture * PLATE_CLIMB;
    const isStraight = left === plateLeft && right === plateRight;
    const split = isStraight ? bottom : plateTop - (plate?.tab ?? 0);
    const behind = plateRects.filter(
      (rect, other): rect is Rect => rect !== null && cells[other]!.row === place.row - 1,
    );
    return {
      x,
      base,
      picture: art,
      plateX: plateXOf(index),
      plateTop,
      arrowSide: wayOut(index) === -1 ? 'left' : 'right',
      areas: [
        { left, top, width: right - left, height: split - top },
        ...(isStraight
          ? []
          : [{ left: plateLeft, top: split, width: plateRight - plateLeft, height: bottom - split }]),
        ...(plate === null ? [] : roofAreas(x, side, top, art.top, behind)),
      ],
    };
  });

  const palace = hasPalace ? plots[PALACE_CELL]! : null;
  const rows = plates.length === 0 ? [] : Array.from({ length: last + 1 }, (_, row) => row);

  return {
    picture,
    step,
    scrolls,
    height,
    plots,
    rowStarts: rows.map((row) => cells.findIndex((place) => place.row === row)),
    groves: cells.slice(plates.length).map((place) => square(xOf(place), baseOf(place.row), picture)),
    edges: rows
      .filter((row) => row % 2 === 1)
      .flatMap((row) => {
        const rect = {
          top: baseOf(row) - picture * LOT.base,
          width: picture / 2,
          height: picture,
        };
        return [
          { side: 'left' as const, rect: { ...rect, left: 0 } },
          { side: 'right' as const, rect: { ...rect, left: width - picture / 2 } },
        ];
      }),
    streets: rows.slice(0, -1).map((row) => ({
      kind: row % 2 === 0 ? ('a' as const) : ('b' as const),
      rect: { left: 0, top: middleOf(row), width, height: step },
    })),
    plaza:
      palace === null
        ? null
        : {
            left: palace.x - cell,
            top: palace.picture.top + palace.picture.height * LOT.middle - cell,
            width: cell * 2,
            height: cell * 2,
          },
    // Under the wall as far as its gate.
    gateRoad: {
      left: (width - cell) / 2,
      top: middleOf(last),
      width: cell,
      height: wallTop + wallHeight / 2 - middleOf(last),
    },
    wall: { left: 0, top: wallTop, width, height: wallHeight },
  };
}
