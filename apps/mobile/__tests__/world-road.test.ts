import { addRoadBed, addWheelMarks, type RoadLinks } from '../src/features/world/rendering/road';
import type { PathSink } from '../src/features/world/rendering/path';

const NONE: RoadLinks = { up: false, down: false, left: false, right: false };
const TILE = { x: 0, y: 0, width: 100, height: 100 };

/** Every point a figure passes through, control points left out. */
function draw(add: typeof addRoadBed, links: Partial<RoadLinks>, rect = TILE) {
  const points: [number, number][] = [];
  let starts = 0;
  const path: PathSink = {
    moveTo: (x, y) => {
      starts += 1;
      points.push([x, y]);
    },
    lineTo: (x, y) => points.push([x, y]),
    quadTo: (_cx, _cy, x, y) => points.push([x, y]),
    close: () => undefined,
  };
  add(path, rect, { ...NONE, ...links });
  return { points, starts };
}

describe('the road', () => {
  it('leaves by the middle of an edge, where the next road tile picks it up', () => {
    const upper = draw(addRoadBed, { up: true, down: true });
    const lower = draw(addRoadBed, { up: true, down: true }, { ...TILE, y: 100 });
    expect(upper.points).toContainEqual([50, 100]);
    expect(lower.points).toContainEqual([50, 100]);
    expect(draw(addRoadBed, { left: true, right: true }).points).toEqual(
      expect.arrayContaining([[0, 50], [100, 50]]),
    );
  });

  it('turns a bend in one curve', () => {
    expect(draw(addRoadBed, { up: true, left: true })).toEqual({ points: [[50, 0], [0, 50]], starts: 1 });
  });

  it('stops short of an edge with no road past it, such as a river bank', () => {
    const { points } = draw(addRoadBed, { up: true });
    expect(Math.max(...points.map(([, y]) => y))).toBe(50);
    expect(draw(addWheelMarks, { up: true }).points.every(([, y]) => y < 50)).toBe(true);
  });

  it('is never blank, even alone', () => {
    expect(draw(addRoadBed, {}).points).toHaveLength(2);
  });
});
