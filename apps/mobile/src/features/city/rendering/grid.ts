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

export type PlotHeightInput = {
  /** Measured height of the scrolling area, or 0 before it is known. */
  visibleHeight: number;
  rows: number;
  /** The plot's width, as `computeSlotLayout` gives it. */
  width: number;
  /** Room the plot leaves around its card, both sides together. */
  inset: number;
  /** Height the name takes at the bottom of the card. */
  captionHeight: number;
  /** How much taller than wide the picture may get, in points. */
  slack: number;
  minTouchTarget: number;
};

/**
 * Lowest the picture may get, as a share of its width. What does
 * not fit goes under the name, and past this the walls and doors of the tallest buildings go too.
 */
const MIN_PICTURE_RATIO = 0.7;

/**
 * The plot height that puts every row in sight, or a scrolling one when that
 * would squeeze the pictures too much.
 */
export function computePlotHeight({
  visibleHeight,
  rows,
  width,
  inset,
  captionHeight,
  slack,
  minTouchTarget,
}: PlotHeightInput): number {
  if (visibleHeight <= 0 || width <= 0 || rows <= 0) return 0;

  const pictureWidth = width - inset;
  // Whole points, like the height it is compared with: otherwise a screen that
  // gives exactly the minimum rounds to just under it, and scrolls.
  const min = Math.max(
    minTouchTarget,
    Math.floor(pictureWidth * MIN_PICTURE_RATIO + inset + captionHeight),
  );
  const max = Math.max(min, pictureWidth + inset + captionHeight + slack);
  // Whole points: a fraction lost to rounding in each row would add up to a
  // scene that scrolls by a pixel.
  const fitted = Math.floor(Math.min(visibleHeight / rows, max));

  // Once it has to scroll there is nothing to gain from low plots: back to square.
  return fitted >= min ? fitted : Math.max(min, width);
}

export type PictureLiftInput = {
  /** Height the art is drawn at, over the whole width of the card. */
  artHeight: number;
  /** Height of the card above the name. */
  room: number;
  /** Where the building starts and ends, as shares of the art's height. */
  top: number;
  base: number;
  /** Air that always stays between the building and the top of the card. */
  margin: number;
};

/**
 * How far up to draw an art too tall for its room: until the building stands on
 * the name, or until the air above it runs out. The building is never cut at the
 * top, and an art that fits does not move.
 */
export function computePictureLift({ artHeight, room, top, base, margin }: PictureLiftInput): number {
  const hidden = artHeight * base - room;
  const air = artHeight * top - margin;
  return Math.max(0, Math.min(hidden, air));
}
