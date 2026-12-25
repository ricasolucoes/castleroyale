export type SlotLayout = {
  columns: number;
  tileSize: number;
  rows: number;
};

/**
 * Fit a server-driven number of plots into a runtime-measured frame.
 *
 * The count is never assumed: today a starter city has 18 plots and the
 * building catalogue grows, so the grid is derived, never authored.
 */
export function computeSlotLayout(
  frameWidth: number,
  slotCount: number,
  baseTileUnit: number,
  minTouchTarget: number,
): SlotLayout {
  const width = Math.max(0, frameWidth);
  let columns = Math.max(1, Math.floor(width / baseTileUnit));
  let tileSize = columns > 0 ? width / columns : 0;

  // Visual size may shrink in a dense grid; the touch area never does. Drop a
  // column rather than ship a plot the thumb cannot reliably hit.
  while (tileSize < minTouchTarget && columns > 1) {
    columns -= 1;
    tileSize = width / columns;
  }

  return { columns, tileSize, rows: Math.ceil(Math.max(0, slotCount) / columns) };
}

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

/**
 * Side of the largest picture over the plot's width: the air beside two lots
 * overlaps, and the lots themselves stay apart.
 */
const MAX_PICTURE = 1.06;

/** Height of the lot's lozenge over its width. */
export const LOT_FLATTENING = (LOT.base - LOT.middle) / LOT.halfWidth;

/** How far a name may climb over the lot's near corner, as a share of the picture. */
const CAPTION_OVERLAP = 0.1;

/** Height over width of `city_wall.png`, which is as wide as the scene. */
export const WALL_RATIO = 424 / 1640;

/**
 * Least of the wall worth drawing, as a share of its height: down to the battlements
 * between the towers. Less is a row of loose stones on the ground.
 */
const MIN_WALL = 0.55;

/** Smallest picture, as a share of the plot's width, before the scene scrolls. */
const MIN_PICTURE_RATIO = 0.7;

export type CityLayoutInput = {
  /** Measured height of the scrolling area, or 0 before it is known. */
  visibleHeight: number;
  /** The plot's width, as `computeSlotLayout` gives it. */
  width: number;
  /** Tallest name in each row, 0 in a row with no building. */
  captions: readonly number[];
  /** Most ground left between a name and the row under it. */
  gap: number;
  /** Height of the whole wall at this width. */
  wallHeight: number;
  minTouchTarget: number;
};

export type CityLayout = {
  /** Side of the square picture. */
  picture: number;
  /** Height of each row, name included. */
  rowHeights: number[];
  /** Where the wall starts, or null when no room is left for it. */
  wallTop: number | null;
};

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** The shared height that spends `available`, with no row under its own minimum. */
function levelRows(minimums: readonly number[], available: number): number {
  const tallestFirst = [...minimums].sort((a, b) => b - a);
  let left = available;
  for (const [index, minimum] of tallestFirst.entries()) {
    const level = left / (tallestFirst.length - index);
    if (minimum <= level) return level;
    left -= minimum;
  }
  return 0;
}

/**
 * The largest square picture that leaves every row in sight, with its names.
 *
 * Rows are equally tall while there is room; when there is not, only the ones
 * with short names give theirs away. A last row with no name ends with its lots,
 * and what is left under it belongs to the wall; the names climb a little over their
 * lots when that is what the wall needs to be seen. Under the smallest picture the
 * scene scrolls, with full-width pictures and no wall.
 */
export function computeCityLayout({
  visibleHeight,
  width,
  captions,
  gap,
  wallHeight,
  minTouchTarget,
}: CityLayoutInput): CityLayout {
  const rows = captions.length;
  if (visibleHeight <= 0 || width <= 0 || rows <= 0) {
    return { picture: 0, rowHeights: [], wallTop: null };
  }

  const isBare = captions[rows - 1] === 0;
  const named = isBare ? captions.slice(0, -1) : captions;
  // The whole lot is inside its own row, or a tap on its near corner would open the plot
  // below. Under a name that holds by itself: every name is taller than what it covers.
  const wholeLot = (picture: number) => Math.ceil(picture * LOT.base);
  const lastLot = (picture: number) => (isBare ? wholeLot(picture) : 0);
  const tallest = Math.max(...captions);
  const bareRows = captions.filter((caption) => caption === 0).length;
  const share = rows * LOT.base - (rows - bareRows) * CAPTION_OVERLAP;

  const widest = Math.floor(width * MAX_PICTURE);
  const fitted = Math.min(widest, Math.floor((visibleHeight - sum(captions) - bareRows) / share));
  const scrolls = fitted < Math.max(width * MIN_PICTURE_RATIO, Math.min(width, minTouchTarget));
  const picture = scrolls ? widest : fitted;
  const roomy = Math.ceil(picture * LOT.base + tallest);
  const lastRow = isBare ? [lastLot(picture)] : [];

  if (scrolls) {
    return { picture, rowHeights: [...named.map(() => roomy + gap), ...lastRow], wallTop: null };
  }

  // The wall is served before the ground between the rows.
  const available = visibleHeight - lastLot(picture);
  const spare = (available - wallHeight) / Math.max(1, named.length) - roomy;
  const wanted = roomy + Math.floor(Math.max(0, Math.min(gap, spare)));
  const minimums = named.map((caption) =>
    caption === 0 ? wholeLot(picture) : picture * (LOT.base - CAPTION_OVERLAP) + caption,
  );
  const minWall = wallHeight * MIN_WALL;
  const hasWall = wallHeight > 0 && sum(minimums) <= available - minWall;
  const level = Math.min(wanted, levelRows(minimums, available - (hasWall ? minWall : 0)));
  // Whole points: a fraction rounded up in each row would scroll by a pixel.
  const rowHeights = [
    ...minimums.map((minimum) => Math.floor(Math.max(minimum, level))),
    ...lastRow,
  ];

  const left = visibleHeight - sum(rowHeights);
  return {
    picture,
    rowHeights,
    // Never with ground under it: with room to spare it stands on the bottom edge.
    wallTop: hasWall ? visibleHeight - Math.min(left, wallHeight) : null,
  };
}
