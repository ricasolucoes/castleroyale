/**
 * Pure layout for the plates with the names of the cities: how a name breaks, and where its
 * plate goes in the frame. `placePlates` runs on the UI thread, once per frame.
 */

import { breakLines } from '@/features/city/rendering/caption';

import { isAwayFromHome, mapOrigin, type MapCamera, type MapView } from './camera';

/** From the middle of a city's tile down to its plate, in tiles. */
const PLATE_DROP = 0.5;

/** What a castle covers around the middle of its tile, in tiles. */
const CASTLE_SIDE = 0.62;
const CASTLE_TOP = 0.95;
const CASTLE_BOTTOM = 0.4;

/** Share of a castle in sight from which it can be told what it is, and its plate shows. */
const RECOGNISABLE = 0.38;

/** Step of the search for a width, in points. */
const ROOM_STEP = 8;

/** Lines of a name with the row to itself, and of one with another city near in it. */
const LINES_ALONE = 2;
const LINES_CROWDED = 3;

export type PlateSize = { width: number; height: number };

/** What the plates keep clear of, in points. The controls are gone while a sheet covers the map. */
export type PlateLimits = {
  /** Between a plate and the edge of the map or a control. */
  gap: number;
  /** The zoom buttons, from the top right corner of the map. */
  corner: PlateSize;
  /** The buttons at the bottom of the map: more of them once the map has left home. */
  bottom: { home: number; away: number };
};

/** Tiles to the nearest other city of the same row, whose plate would be beside this one. */
export function tilesToNeighbour(
  city: { x: number; y: number },
  cities: readonly { x: number; y: number }[],
): number {
  let nearest = Infinity;
  for (const other of cities) {
    if (other.y === city.y && other.x !== city.x) {
      nearest = Math.min(nearest, Math.abs(other.x - city.x));
    }
  }
  return nearest;
}

/** The words of a name, with a particle ("de", "von") held to the word it belongs to. */
function piecesOf(label: string): string[] {
  const pieces: string[] = [];
  let particle = '';
  for (const word of label.split(/\s+/).filter(Boolean)) {
    if (/^\p{Ll}{1,3}$/u.test(word)) particle += `${word} `;
    else {
      pieces.push(particle + word);
      particle = '';
    }
  }
  return particle ? [...pieces, particle.trim()] : pieces;
}

/**
 * The name with its breaks written in it, so that the plate is as wide as the longest line, and
 * the room its text may take. The narrowest room that holds it in few lines wins. A word longer
 * than `max` breaks by itself.
 */
export function wrapName(
  label: string,
  fontSize: number,
  room: { start: number; beside: number; max: number },
): { text: string; width: number } {
  const words = piecesOf(label);
  const isCrowded = room.beside < room.start;
  const maxLines = isCrowded ? LINES_CROWDED : LINES_ALONE;
  const start = Math.max(ROOM_STEP, isCrowded ? room.beside : room.start);

  for (let width = start; width < room.max; width += ROOM_STEP) {
    // With an empty word after it, a word too long for the line takes two.
    const holdsWords = words.every((word) => breakLines([word, ''], fontSize, width).length === 1);
    const lines = breakLines(words, fontSize, width);
    if (holdsWords && lines.length <= maxLines) return { text: lines.join('\n'), width };
  }
  return { text: breakLines(words, fontSize, room.max).join('\n'), width: room.max };
}

type Rect = { x: number; y: number; width: number; height: number };

/** Where the top left corner of a plate goes in the frame. */
export type PlatePlace = { x: number; y: number; opacity: 0 | 1 };

const HIDDEN: PlatePlace = { x: 0, y: 0, opacity: 0 };

/** Weights of what a plate covers, over the area of another plate that it covers. */
const OWN_CASTLE = 100;
const OTHER_CASTLE = 0.5;
/** What a spot costs for not being the one under the castle, in square points: over it, then beside it. */
const OVER = 60;
const BESIDE = 120;
/** The same for each point a plate is pushed up or down by another. */
const PUSHED = 6;
/** What it costs to be nearer to another plate than the gap between two. */
const CROWDING = 400;

function sharedArea(a: Rect, b: Rect): number {
  'worklet';
  const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return across > 0 && down > 0 ? across * down : 0;
}

/** The nearest place whole inside the map, off the buttons. `bottom` is where the free map ends. */
function keepInside(
  x: number,
  y: number,
  size: PlateSize,
  bottom: number,
  view: MapView,
  { gap, corner }: PlateLimits,
): Rect {
  'worklet';
  const hasSheet = view.coveredBottom > 0;
  const top = Math.max(gap, Math.min(y, bottom - gap - size.height));

  // The nearer to the height of the zoom buttons, the further from their side: all the way
  // before it is beside them, with no jump.
  const nearCorner = (corner.height + gap + corner.width - top) / corner.width;
  const aside = hasSheet ? 0 : corner.width * Math.min(1, Math.max(0, nearCorner));
  const right = view.frame.width - gap - aside - size.width;
  return { ...size, x: Math.max(gap, Math.min(x, right)), y: top };
}

/**
 * Where every plate goes, in the order of the cities. A plate hangs under its castle. Where that
 * does not fit in the map it slides to stay whole, or goes over the castle or beside it, wherever
 * it covers least. It shows only while enough of the castle does, never half transparent.
 */
export function placePlates(
  cities: readonly { x: number; y: number }[],
  sizes: readonly (PlateSize | null | undefined)[],
  camera: MapCamera,
  view: MapView,
  limits: PlateLimits,
): PlatePlace[] {
  'worklet';
  const { extent, frame } = view;
  const scale = view.tileSize * camera.zoom;
  const origin = mapOrigin(camera, view);
  const mapBottom = frame.height - view.coveredBottom;
  const buttons = isAwayFromHome(camera, view) ? limits.bottom.away : limits.bottom.home;
  const bottom = view.coveredBottom > 0 ? mapBottom : frame.height - buttons;

  // Its margin counts as covered too: what shows of a castle there is a sliver.
  const zoomButtons: Rect = { ...limits.corner, x: frame.width - limits.corner.width, y: 0 };
  const plateGap = limits.gap / 2;

  const places: PlatePlace[] = cities.map(() => HIDDEN);
  const plates: Rect[] = [];
  const castles: Rect[] = [];
  const moved: { index: number; size: PlateSize; castle: Rect; under: Rect }[] = [];

  cities.forEach((city, index) => {
    const middleX = origin.x + (city.x - extent.minX + 0.5) * scale;
    const middleY = origin.y + (city.y - extent.minY + 0.5) * scale;
    const castle = {
      x: middleX - CASTLE_SIDE * scale,
      y: middleY - CASTLE_TOP * scale,
      width: 2 * CASTLE_SIDE * scale,
      height: (CASTLE_TOP + CASTLE_BOTTOM) * scale,
    };
    const shownX = Math.min(frame.width, castle.x + castle.width) - Math.max(0, castle.x);
    const shownY = Math.min(mapBottom, castle.y + castle.height) - Math.max(0, castle.y);
    if (shownX <= 0 || shownY <= 0) return;
    castles.push(castle);

    const covered = view.coveredBottom > 0 ? 0 : sharedArea(castle, zoomButtons);
    const shown = (shownX * shownY - covered) / (castle.width * castle.height);
    if (shown < RECOGNISABLE) return;

    const size = sizes[index];
    if (!size) return;
    const x = middleX - size.width / 2;
    const y = middleY + PLATE_DROP * scale;
    const under = keepInside(x, y, size, bottom, view, limits);
    if (under.x === x && under.y === y) {
      plates.push(under);
      places[index] = { x, y, opacity: 1 };
    } else {
      moved.push({ index, size, castle, under });
    }
  });

  // Those that fit where they belong are settled: the others go around them.
  for (const { index, size, castle, under } of moved) {
    const middle = castle.x + (castle.width - size.width) / 2;
    const level = castle.y + (castle.height - size.height) / 2;
    const over = castle.y - (PLATE_DROP - CASTLE_BOTTOM) * scale - size.height;
    const above = keepInside(middle, over, size, bottom, view, limits);
    const spots = [
      { rect: under, cost: 0 },
      { rect: above, cost: OVER },
      { rect: keepInside(castle.x + castle.width, level, size, bottom, view, limits), cost: BESIDE },
      { rect: keepInside(castle.x - size.width, level, size, bottom, view, limits), cost: BESIDE },
    ];
    for (const plate of plates) {
      for (const top of [plate.y - size.height - plateGap, plate.y + plate.height + plateGap]) {
        const rect = keepInside(middle, top, size, bottom, view, limits);
        const pushed = Math.min(Math.abs(rect.y - under.y), Math.abs(rect.y - above.y));
        spots.push({ rect, cost: OVER + pushed * PUSHED });
      }
    }
    let best = under;
    let least = Infinity;
    for (const { rect, cost } of spots) {
      let total = cost + sharedArea(rect, castle) * OWN_CASTLE;
      // Just under the gap, so that a plate pushed exactly that far is clear of it.
      const near = plateGap - 0.5;
      const around = {
        x: rect.x - near,
        y: rect.y - near,
        width: rect.width + near * 2,
        height: rect.height + near * 2,
      };
      for (const plate of plates) {
        if (sharedArea(around, plate) > 0) total += CROWDING + sharedArea(rect, plate);
      }
      for (const other of castles) {
        if (other !== castle) total += sharedArea(rect, other) * OTHER_CASTLE;
      }
      if (total < least) {
        least = total;
        best = rect;
      }
    }
    plates.push(best);
    places[index] = { x: best.x, y: best.y, opacity: 1 };
  }
  return places;
}
