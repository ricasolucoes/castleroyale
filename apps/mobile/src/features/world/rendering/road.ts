import type { PathSink } from './path';

type Rect = { x: number; y: number; width: number; height: number };

/** Which of the four neighbours of a road tile are road too. */
export type RoadLinks = { up: boolean; down: boolean; left: boolean; right: boolean };

/** Width of the worn bed, in tiles. What is left on each side is the shoulder. */
export const ROAD_BED_WIDTH = 0.52;

/** The bed is `terrainColors.road.detail` at this strength: worn earth, not a bright strip. */
export const ROAD_BED_OPACITY = 0.6;

/** How far the bed sways off the middle of the tile. */
const SWAY = 0.07;

/** Wheel marks of one arm, uneven on purpose: across the way, then from and to along it. */
const WHEEL_MARKS = [
  [-0.1, 0.06, 0.24],
  [-0.13, 0.36, 0.42],
  [0.12, 0.2, 0.27],
  [0.09, 0.36, 0.5],
] as const;

/** The arms of a road tile, as the unit step from its centre to each linked edge. */
function arms({ up, down, left, right }: RoadLinks): [number, number][] {
  const steps: [number, number][] = [];
  if (up) steps.push([0, -1]);
  if (right) steps.push([1, 0]);
  if (down) steps.push([0, 1]);
  if (left) steps.push([-1, 0]);
  return steps;
}

/**
 * The centre line of the bed, to be stroked `ROAD_BED_WIDTH` wide with round caps.
 *
 * It leaves the tile in the middle of an edge only where the next tile is road,
 * so the bed runs on without a seam. With no road ahead the cap closes it short of
 * the edge: a road that meets a river stops at the bank. There is no bridge to
 * draw, because the server never says that a river tile can be crossed.
 */
export function addRoadBed(path: PathSink, rect: Rect, links: RoadLinks): void {
  const at = (x: number, y: number) =>
    [rect.x + rect.width * (0.5 + x), rect.y + rect.height * (0.5 + y)] as const;
  const steps = arms(links);
  const [first, second] = steps;

  if (!first) {
    path.moveTo(...at(-0.12, 0));
    path.lineTo(...at(0.12, 0));
    return;
  }

  // A bend is one curve through the tile, not two arms meeting at a corner.
  if (second && steps.length === 2 && first[0] !== -second[0]) {
    path.moveTo(...at(first[0] / 2, first[1] / 2));
    path.quadTo(...at(0, 0), ...at(second[0] / 2, second[1] / 2));
    return;
  }

  // Opposite arms sway to opposite sides, so the line keeps its direction both
  // through the centre and into the next tile.
  for (const [dx, dy] of steps) {
    path.moveTo(...at(dx / 2, dy / 2));
    path.quadTo(...at(dx / 4 - dy * SWAY, dy / 4 + dx * SWAY), ...at(0, 0));
  }
}

/** Short wheel marks that follow the sway of the bed. Unbroken ruts read as rails. */
export function addWheelMarks(path: PathSink, rect: Rect, links: RoadLinks): void {
  for (const [dx, dy] of arms(links)) {
    const at = (across: number, along: number) => {
      // Where the bed's own curve is, this far along the arm.
      const side = across + 4 * along * (1 - 2 * along) * SWAY;
      return [
        rect.x + rect.width * (0.5 + dx * along - dy * side),
        rect.y + rect.height * (0.5 + dy * along + dx * side),
      ] as const;
    };
    for (const [across, from, to] of WHEEL_MARKS) {
      path.moveTo(...at(across, from));
      path.quadTo(...at(across, (from + to) / 2), ...at(across, to));
    }
  }
}
