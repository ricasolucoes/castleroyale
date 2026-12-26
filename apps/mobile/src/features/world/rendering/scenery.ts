import type { WorldTile } from '@castleroyale/contracts';

import { castleMarker, playerAllianceTag, type CastleMarker } from './castle';
import type { MapMarker } from './commands';
import type { TileBounds } from './cull';

/**
 * What the painted map is made of, and where each picture goes.
 *
 * Pure, like `commands.ts`: no React and no Skia. Everything is measured in TILES from the
 * top-left corner of the loaded map, and depends only on the tiles and the cities, so a
 * place looks the same every time it is loaded. No picture stands for anything the server
 * did not say: loose trees and rocks are on plains, which stay plains.
 */

/** One picture of `map_sprites.png`, in its own pixels and in tiles. */
export type Sprite = {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Width of the picture on the map. The height follows. */
  tiles: number;
  /** Where the picture touches the ground, from its top, as a share of its height. */
  foot: number;
};

/** `we` carries a road that runs west to east, `ns` one that runs north to south. */
type BridgeName = `bridge_${'we' | 'ns'}${'' | '_first' | '_middle' | '_last'}`;

export type SpriteName =
  | 'patch_forest'
  | 'patch_hills'
  | 'patch_mountains'
  | 'shore'
  | 'water'
  | 'road'
  | 'forest_a'
  | 'forest_b'
  | 'forest_c'
  | 'hills_a'
  | 'hills_b'
  | 'mountains_a'
  | 'mountains_b'
  | 'range_a'
  | 'range_b'
  | 'range_c'
  | 'crag_a'
  | 'crag_b'
  | 'spur_a'
  | 'spur_b'
  | 'downs_a'
  | 'downs_b'
  | 'downs_c'
  | 'knoll_a'
  | 'knoll_b'
  | 'grove_a'
  | 'grove_b'
  | 'grove_c'
  | 'copse_a'
  | 'copse_b'
  | 'copse_c'
  | 'reeds_a'
  | 'reeds_b'
  | 'trees'
  | 'rocks'
  | BridgeName
  | 'castle_player'
  | 'castle_ally'
  | 'castle_other';

/** A picture and the point of the map its foot is on. `scale` is 1 when absent. */
export type Placement = { sprite: SpriteName; x: number; y: number; scale?: number };

export type Scenery = {
  /** Flat, in the order they are drawn. */
  ground: Placement[];
  /** What has height, from the back to the front. */
  standing: Placement[];
};

const CASTLES: Record<CastleMarker, SpriteName> = {
  player: 'castle_player',
  ally: 'castle_ally',
  city: 'castle_other',
};

const FORESTS = ['forest_a', 'forest_b', 'forest_c'] as const;

const PATCHES: Partial<Record<WorldTile['terrain'], SpriteName>> = {
  forest: 'patch_forest',
  hills: 'patch_hills',
  mountains: 'patch_mountains',
};

/** Tiles across one repeat of `map_ground.jpg`. */
export const GROUND_TILES = 4;

/** Shares of the plains with something on them. */
const TREES = 0.2;
const ROCKS = 0.1;

/** Steps of road from the middle of a tile to its edge. */
const ROAD_STEPS = 6;
/** How far the road strays from the middle of its tiles, in bends much longer than a tile. */
const ROAD_STRAY = 0.25;

/** Stamps of water from one edge of a tile to another. */
const RIVER_STEPS = 6;
/** How far the river strays from the middle of its tiles, in slow bends and tile by tile. */
const RIVER_BEND = 0.27;
const RIVER_STRAY = 0.07;
/** Reaches the corners of a tile, for one with water all around. */
const OPEN_WATER = 1.65;
/** How far a corner of the river is cut, towards the inside. */
const RIVER_CUT = 0.22;
/** How far out of the middle of its tile the edge of a lake is, and how much that varies. */
const LAKE_SHORE = -0.06;
const LAKE_WAVE = 0.38;
/** Size of the water stamp: the narrowest river, and how much wider it gets. */
const RIVER_NARROW = 0.76;
const RIVER_VARIES = 0.17;
/** The river under a bridge, which its arch was built for. */
const RIVER_AT_BRIDGE = 0.95;
/** Radius of the water and of a road, in tiles, in their pictures at scale 1. */
const WATER_RADIUS = 0.46;
const ROAD_RADIUS = 0.15;
/** Shares of the river tiles with reeds on a bank. */
const REEDS = 0.45;

/** What a picture covers around its foot, in tiles. */
type Size = { side: number; up: number; down: number };

/** What the trees of a picture take up. */
const WOODS = {
  grove: { names: ['grove_a', 'grove_b', 'grove_c'], side: 0.4, up: 0.78, down: 0.32 },
  copse: { names: ['copse_a', 'copse_b', 'copse_c'], side: 0.26, up: 0.55, down: 0.19 },
} as const;
type Wood = keyof typeof WOODS;

type Rise = Size & { names: readonly SpriteName[] };

/** What rises on a block of hills or mountains, and what it takes up at scale 1. */
const RELIEF: Record<'hills' | 'mountains', Record<'alone' | 'summit' | 'slope' | 'foot', Rise>> = {
  hills: {
    alone: { names: ['hills_a', 'hills_b'], side: 0.6, up: 0.55, down: 0.3 },
    summit: { names: ['downs_a', 'downs_b', 'downs_c'], side: 0.9, up: 0.58, down: 0.42 },
    slope: { names: ['knoll_a', 'knoll_b'], side: 0.5, up: 0.38, down: 0.26 },
    foot: { names: ['knoll_a', 'knoll_b'], side: 0.5, up: 0.38, down: 0.26 },
  },
  mountains: {
    alone: { names: ['mountains_a', 'mountains_b'], side: 0.65, up: 0.95, down: 0.3 },
    summit: { names: ['range_a', 'range_b', 'range_c'], side: 0.9, up: 1.35, down: 0.55 },
    slope: { names: ['crag_a', 'crag_b'], side: 0.55, up: 0.8, down: 0.32 },
    foot: { names: ['spur_a', 'spur_b'], side: 0.34, up: 0.35, down: 0.2 },
  },
};

/** Smaller and nearer the middle of its tile, until a picture covers no water, road or castle. */
const FITS = [
  [1, 1],
  [0.85, 0.5],
  [0.7, 0.2],
  [0.7, -0.4],
] as const;

/** What a castle takes up around the middle of its tile, in tiles. */
const CASTLE_SIDE = 0.6;
const CASTLE_FRONT = 0.4;

/** From the middle of the tile to where a bridge touches the ground. */
const BRIDGE_END = 0.6;

/** How far below the middle of its tile a castle stands, so that it fills the tile. */
export const CASTLE_DROP = 0.12;

/** From 0 up to 1, always the same for the same place. `salt` tells its uses apart. */
export function placeNoise(x: number, y: number, salt: number): number {
  let hash = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(salt, 1274126177);
  hash = Math.imul(hash ^ (hash >>> 13), 1103515245);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

/** How far a road on this row or column is from the middle of it, `along` the way. */
const roadStray = (along: number, lane: number, salt: number) =>
  ROAD_STRAY *
  (0.55 * Math.sin(0.78 * along + 6.28 * placeNoise(lane, 0, salt)) +
    0.45 * Math.sin(1.37 * along + 6.28 * placeNoise(lane, 1, salt)));

/** From -1 to 1 along the shore of a lake: its coves and its points. */
const shoreWave = (along: number, lane: number) =>
  0.6 * Math.sin(1.35 * along + 6.28 * placeNoise(lane, 0, 14)) +
  0.4 * Math.sin(2.3 * along + 6.28 * placeNoise(lane, 1, 14));

/** Tiles past the edge of the loaded map that are asked about more than once. */
const MARGIN = 2;

/** What `find` says of each tile, worked out once. */
function perTile<T>(
  { minX, maxX, minY, maxY }: TileBounds,
  find: (x: number, y: number) => T,
): (x: number, y: number) => T {
  const columns = maxX - minX + 1 + 2 * MARGIN;
  const rows = maxY - minY + 1 + 2 * MARGIN;
  const found = new Array<T | undefined>(columns * rows).fill(undefined);
  return (x, y) => {
    const column = x - minX + MARGIN;
    const row = y - minY + MARGIN;
    if (column < 0 || row < 0 || column >= columns || row >= rows) return find(x, y);
    const slot = row * columns + column;
    const known = found[slot];
    if (known !== undefined) return known;
    const answer = find(x, y);
    found[slot] = answer;
    return answer;
  };
}

/** Up, right, down and left. */
const SIDES = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;
const CORNERS = [
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
] as const;

const AROUND = [...SIDES, ...CORNERS] as const;

/** A point of a river or a road, and how wide it is there. */
type PathPoint = { x: number; y: number; scale: number };

const between = (a: PathPoint, b: PathPoint): PathPoint => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
  scale: (a.scale + b.scale) / 2,
});

/** `share` of the way from `a` to `c`, bent towards `b`. */
function onCurve(a: PathPoint, b: PathPoint, c: PathPoint, share: number): PathPoint {
  const [first, second, third] = [(1 - share) ** 2, 2 * share * (1 - share), share ** 2];
  return {
    x: a.x * first + b.x * second + c.x * third,
    y: a.y * first + b.y * second + c.y * third,
    scale: a.scale * first + b.scale * second + c.scale * third,
  };
}

type Direction = readonly [dx: number, dy: number];
const EAST: Direction = [1, 0];
const SOUTH: Direction = [0, 1];

export function buildScenery(input: {
  tiles: readonly WorldTile[];
  cities: readonly MapMarker[];
  bounds: TileBounds;
}): Scenery {
  const { bounds } = input;
  const tiles = input.tiles.filter(
    ({ x, y }) => x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY,
  );
  const cities = input.cities.filter(
    ({ x, y }) => x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY,
  );
  const columns = bounds.maxX - bounds.minX + 1;
  const isInside = (x: number, y: number) =>
    x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY;
  const slotOf = (x: number, y: number) => (y - bounds.minY) * columns + x - bounds.minX;
  const size = columns * (bounds.maxY - bounds.minY + 1);
  const terrains = new Array<WorldTile['terrain'] | null>(size).fill(null);
  for (const tile of tiles) terrains[slotOf(tile.x, tile.y)] = tile.terrain;
  const terrainAt = (x: number, y: number) => (isInside(x, y) ? terrains[slotOf(x, y)]! : null);
  const taken = new Uint8Array(size);
  for (const city of cities) taken[slotOf(city.x, city.y)] = 1;
  const isTaken = (x: number, y: number) => isInside(x, y) && taken[slotOf(x, y)] === 1;
  const place = (sprite: SpriteName, x: number, y: number): Placement => ({
    sprite,
    x: x - bounds.minX + 0.5,
    y: y - bounds.minY + 0.5,
  });

  const patches: Placement[] = [];
  const water: PathPoint[] = [];
  const shore: PathPoint[] = [];
  const road: Placement[] = [];
  const standing: Placement[] = [];

  const isRiver = (x: number, y: number) => terrainAt(x, y) === 'river';
  const isRoad = (x: number, y: number) => terrainAt(x, y) === 'road';

  /** Whether the river passes under this tile of a road that runs along (`dx`, `dy`). */
  const isCut = (x: number, y: number, [dx, dy]: Direction) =>
    isRoad(x, y) && isRiver(x - dy, y - dx) && isRiver(x + dy, y + dx);
  /** A river that reaches the road at one tile and leaves it at the next, on the other side. */
  const isStep = (x: number, y: number, [dx, dy]: Direction) => {
    const [nextX, nextY] = [x + dx, y + dy];
    if (!isRoad(x, y) || !isRoad(nextX, nextY)) return false;
    if (isCut(x, y, [dx, dy]) || isCut(nextX, nextY, [dx, dy])) return false;
    return (
      (isRiver(x - dy, y - dx) && isRiver(nextX + dy, nextY + dx)) ||
      (isRiver(x + dy, y + dx) && isRiver(nextX - dy, nextY - dx))
    );
  };
  const isCrossing = (x: number, y: number, along: Direction) =>
    isCut(x, y, along) ||
    isStep(x, y, along) ||
    isStep(x - along[0], y - along[1], along);
  /** The way the road crosses the river at this tile, or null where it does not. */
  const bridgeAt = perTile(bounds, (x, y): Direction | null => {
    if (!isRoad(x, y)) return null;
    if (isCrossing(x, y, SOUTH)) return SOUTH;
    return isCrossing(x, y, EAST) ? EAST : null;
  });
  // The water goes on under the bridge.
  const isWet = (x: number, y: number) => isRiver(x, y) || bridgeAt(x, y) !== null;

  const isKnown = (x: number, y: number) => terrainAt(x, y) !== null;

  /** Where the loaded map ends, a river or a road that runs into the end goes on, unless it turns there. */
  const goesOn = (is: typeof isWet, x: number, y: number) =>
    is(x, y) ||
    (!isKnown(x, y) &&
      SIDES.some(
        ([dx, dy]) =>
          is(x + dx, y + dy) &&
          is(x + 2 * dx, y + 2 * dy) &&
          [1, -1].every(
            (side) =>
              !is(x + dx + side * dy, y + dy + side * dx) ||
              is(x + 2 * dx + side * dy, y + 2 * dy + side * dx),
          ),
      ));
  const flows = perTile(bounds, (x, y) => goesOn(isWet, x, y));

  /** The tiles this one shares its water with. A corner only joins what no side does. */
  const outletsOf = perTile(bounds, (x, y): Direction[] => {
    const outlets: Direction[] = [
      ...SIDES.filter(([dx, dy]) => flows(x + dx, y + dy)),
      ...CORNERS.filter(
        ([dx, dy]) => isWet(x + dx, y + dy) && !isWet(x + dx, y) && !isWet(x, y + dy),
      ),
    ];
    // At the end of the loaded map there is always a way out, never the end of a river.
    const exit = outlets.length < 2 && SIDES.find(([dx, dy]) => !isKnown(x + dx, y + dy));
    return exit ? [...outlets, exit] : outlets;
  });
  /** Whether four tiles of water meet at a corner of this one. */
  const isWide = (x: number, y: number) =>
    CORNERS.some(([dx, dy]) => isWet(x + dx, y) && isWet(x, y + dy) && isWet(x + dx, y + dy));
  /** The point that pulls the shore of a lake or of a wide river, where one of its sides or two are dry. */
  const shoreAt = (x: number, y: number): PathPoint | null => {
    const dry = SIDES.filter(([dx, dy]) => !flows(x + dx, y + dy));
    const scale = 0.96 + 0.08 * placeNoise(x, y, 11);
    const [side] = dry;
    if (dry.length === 1 && side) {
      const out = LAKE_SHORE + LAKE_WAVE * (side[0] === 0 ? shoreWave(x, y) : shoreWave(y, x));
      return { x: x + side[0] * out, y: y + side[1] * out, scale };
    }
    if (dry.length === 2 && dry[0]![0] !== -dry[1]![0]) {
      const cut = 0.14 + 0.12 * placeNoise(x, y, 15);
      return {
        x: x - cut * (dry[0]![0] + dry[1]![0]),
        y: y - cut * (dry[0]![1] + dry[1]![1]),
        scale,
      };
    }
    return null;
  };
  /** The point that pulls the river as it passes a tile. The curve only comes near it. */
  const bendAt = perTile(bounds, (x, y): PathPoint => {
    if (bridgeAt(x, y)) return { x, y, scale: RIVER_AT_BRIDGE };
    const isBroad = isWide(x, y);
    const shore = isBroad && isKnown(x, y) ? shoreAt(x, y) : null;
    if (shore) return shore;
    // A step or a corner is cut short, so that a flight of steps makes a slanted river.
    const [first, second] = isKnown(x, y) ? outletsOf(x, y) : [];
    const turns = first && second && (first[0] !== -second[0] || first[1] !== -second[1]);
    const sway = turns ? 0.35 : isBroad ? 1.1 : 1;
    const cut = isBroad ? RIVER_CUT / 2 : RIVER_CUT;
    const wave = (along: number, across: number, salt: number) =>
      sway *
      (RIVER_BEND * Math.sin(1.15 * along + 0.5 * across + 1.8 * placeNoise(x, y, salt)) +
        RIVER_STRAY * (placeNoise(x, y, salt + 1) * 2 - 1));
    return {
      x: x + wave(y, x, 7) + (turns ? cut * (first[0] + second[0]) : 0),
      y: y + wave(x, y, 9) + (turns ? cut * (first[1] + second[1]) : 0),
      scale: RIVER_NARROW + RIVER_VARIES * (isBroad ? 1 : placeNoise(x, y, 11)),
    };
  });
  /** One stamp of water with its bank. Each strays a little, so the bank is never even. */
  const pour = (point: PathPoint, salt: number) => {
    const [x, y] = [Math.round(point.x * 64), Math.round(point.y * 64)];
    const scale = point.scale * (0.95 + 0.1 * placeNoise(x, y, salt));
    water.push({ ...point, scale });
    shore.push({
      x: point.x + (placeNoise(x, y, salt + 1) - 0.5) * 0.09,
      y: point.y + (placeNoise(x, y, salt + 2) - 0.5) * 0.09,
      scale: scale * (0.94 + 0.12 * placeNoise(x, y, salt + 3)),
    });
  };
  const pourTile = (x: number, y: number) => {
    // Where four tiles of water meet, no bank shows between them.
    for (const [dx, dy] of CORNERS) {
      const isMine = (dx === 1 && dy === 1) || !isKnown(x + dx, y + dy);
      if (isMine && flows(x + dx, y) && flows(x, y + dy) && flows(x + dx, y + dy)) {
        pour({ x: x + dx / 2, y: y + dy / 2, scale: 1.05 }, 12);
      }
    }
    if (!bridgeAt(x, y) && [...SIDES, ...CORNERS].every(([dx, dy]) => flows(x + dx, y + dy))) {
      // In the middle of a lake there is no bank, and one stamp covers the tile.
      water.push({ x, y, scale: OPEN_WATER });
      return;
    }
    const middle = bendAt(x, y);
    const outlets = outletsOf(x, y);
    if (outlets.length > 2 && isWide(x, y)) {
      // Between the shore and the open water, wherever the shore goes.
      for (const [dx, dy] of outlets) {
        if (flows(x - dx, y - dy)) continue;
        water.push({ x: x + dx * 0.42, y: y + dy * 0.42, scale: RIVER_AT_BRIDGE });
      }
      // Land that juts into the lake is worn round.
      for (const [dx, dy] of CORNERS) {
        if (flows(x + dx, y + dy) || !flows(x + dx, y) || !flows(x, y + dy)) continue;
        const out = 0.17 + 0.06 * placeNoise(x, y, 15);
        pour({ x: x + dx * out, y: y + dy * out, scale: 0.94 }, 12);
      }
    }
    const mouth = ([dx, dy]: Direction) => between(middle, bendAt(x + dx, y + dy));
    if (outlets.length < 2) {
      // A pond, or the last tile of a river, which narrows to its end.
      const start = outlets[0]
        ? mouth(outlets[0])
        : { x: middle.x - 0.16, y: middle.y - 0.05, scale: middle.scale * 0.8 };
      const end = outlets[0] ? middle : { ...middle, x: middle.x + 0.14 };
      for (let step = 0; step <= 3; step += 1) {
        const point = onCurve(start, between(start, end), end, step / 3);
        pour({ ...point, scale: point.scale * (1 - 0.06 * step) }, 12);
      }
      return;
    }
    const isFilled = ([ax, ay]: Direction, [bx, by]: Direction) =>
      ax * bx + ay * by === 0 && flows(x + ax + bx, y + ay + by);
    outlets.forEach((from, index) => {
      let isJoined = false;
      for (const to of outlets) {
        // Two sides with water in the corner between them have no bank to round there.
        if (to === from || (outlets.length > 2 && isFilled(from, to))) continue;
        isJoined = true;
        if (outlets.indexOf(to) < index) continue;
        const [start, end] = [mouth(from), mouth(to)];
        for (let step = 0; step < RIVER_STEPS; step += 1) {
          pour(onCurve(start, middle, end, (step + 0.5) / RIVER_STEPS), 12);
        }
      }
      if (!isJoined) {
        const end = mouth(from);
        for (const share of [0.5, 1]) pour(onCurve(middle, between(middle, end), end, share), 12);
      }
    });
  };

  /** The ground of hills and mountains, worn away at the edge of a block and spilt past it. */
  const spread = (patch: SpriteName, x: number, y: number, terrain: WorldTile['terrain']) => {
    const isSame = (dx: number, dy: number) => (terrainAt(x + dx, y + dy) ?? terrain) === terrain;
    const lay = (atX: number, atY: number, scale: number) =>
      patches.push({ ...place(patch, atX, atY), scale });
    const open = SIDES.filter(([dx, dy]) => !isSame(dx, dy));
    if (open.length === 0) {
      patches.push(place(patch, x, y));
      return;
    }
    const worn = placeNoise(x, y, 100);
    let atX = x;
    let atY = y;
    for (const [dx, dy] of open) {
      atX -= dx * (0.08 + 0.16 * worn);
      atY -= dy * (0.08 + 0.16 * worn);
    }
    lay(atX, atY, (open.length > 1 ? 0.66 : 0.76) + 0.2 * placeNoise(x, y, 101));
    open.forEach(([dx, dy], side) => {
      if (placeNoise(x, y, 102 + side) > 0.7) return;
      const along = (placeNoise(x, y, 106 + side) - 0.5) * 0.8;
      const out = 0.12 + 0.3 * placeNoise(x, y, 110 + side);
      lay(
        x + dx * out + (dx === 0 ? along : 0),
        y + dy * out + (dy === 0 ? along : 0),
        0.32 + 0.3 * placeNoise(x, y, 114 + side),
      );
    });
  };

  for (const { x, y, terrain } of tiles) {
    const patch = PATCHES[terrain];
    if (terrain === 'hills' || terrain === 'mountains') spread(patch!, x, y, terrain);
    else if (patch) patches.push(place(patch, x, y));
    if (isWet(x, y)) pourTile(x, y);

    const bridge = bridgeAt(x, y);
    if (bridge) {
      const [dx, dy] = bridge;
      const isLonger = (side: 1 | -1) => bridgeAt(x + dx * side, y + dy * side) === bridge;
      const before = isLonger(-1);
      const after = isLonger(1);
      const part = before ? (after ? '_middle' : '_last') : after ? '_first' : '';
      standing.push(place(`bridge_${dx === 1 ? 'we' : 'ns'}${part}`, x, y));
      // The earth starts where the bridge ends, never over the water.
      for (const side of [-1, 1] as const) {
        if (isWet(x + dx * side, y + dy * side)) continue;
        road.push(place('road', x + dx * side * BRIDGE_END, y + dy * side * BRIDGE_END));
      }
    } else if (terrain === 'road') {
      const middle = { x: x + roadStray(y, x, 4), y: y + roadStray(x, y, 5), scale: 1 };
      const ways = SIDES.filter(([dx, dy]) => goesOn(isRoad, x + dx, y + dy));
      /** `share` of the way from the middle to an edge. Both tiles of an edge meet there. */
      const onWay = ([dx, dy]: Direction, share: number): PathPoint => {
        // A bridge is in the middle of its tile, and so is the road that reaches it.
        const eased = bridgeAt(x + dx, y + dy) ? 1 - share * share * (3 - 2 * share) : 1;
        return {
          x:
            dx === 0
              ? x + roadStray(y + (dy * share) / 2, x, 4) * eased
              : middle.x + (x + dx / 2 - middle.x) * share,
          y:
            dy === 0
              ? y + roadStray(x + (dx * share) / 2, y, 5) * eased
              : middle.y + (y + dy / 2 - middle.y) * share,
          scale: 1,
        };
      };
      /** Stamps that vary a little, so that the same grain never shows at a steady step. */
      const tread = (point: PathPoint) => {
        const grain = placeNoise(Math.round(point.x * 64), Math.round(point.y * 64), 13);
        road.push({ ...place('road', point.x, point.y), scale: 0.92 + 0.16 * grain });
      };
      /** The stamp on an edge is laid by one of its two tiles: twice, it would show as a knot. */
      const isLaid = ([dx, dy]: Direction) =>
        dx + dy < 0 && isRoad(x + dx, y + dy) && !bridgeAt(x + dx, y + dy);
      const [first, second] = ways;
      if (ways.length === 2 && first && second && first[0] !== -second[0]) {
        // A turn is one curve, not a corner.
        const [start, end] = [onWay(first, 1), onWay(second, 1)];
        const last = 2 * ROAD_STEPS;
        for (let step = 0; step <= last; step += 1) {
          if ((step === 0 && isLaid(first)) || (step === last && isLaid(second))) continue;
          tread(onCurve(start, middle, end, step / last));
        }
      } else if (ways.length === 0) {
        // A lone tile is a short stretch of trail that fades at both ends.
        const slant = 0.9 * (placeNoise(x, y, 16) - 0.5);
        for (let step = -4; step <= 4; step += 1) {
          const point = { x: x + step * 0.11, y: y + slant * step * 0.11 + 0.006 * step * step };
          road.push({ ...place('road', point.x, point.y), scale: 0.78 - 0.1 * Math.abs(step) });
        }
      } else {
        tread(middle);
        const branch = ways.length === 3 && ways.find(([dx, dy]) => !goesOn(isRoad, x - dx, y - dy));
        if (branch) {
          // It opens towards both ways of the road it joins.
          for (const way of ways) {
            if (way === branch) continue;
            const [start, end] = [onWay(branch, 0.9), onWay(way, 0.9)];
            for (let step = 1; step < ROAD_STEPS; step += 1) {
              tread(onCurve(start, middle, end, step / ROAD_STEPS));
            }
          }
        }
        for (const way of ways) {
          for (let step = 1; step <= ROAD_STEPS; step += 1) {
            if (step < ROAD_STEPS || !isLaid(way)) tread(onWay(way, step / ROAD_STEPS));
          }
        }
      }
    }
  }

  // Water and road by tile, for what stands beside them to keep off.
  const lowAt = new Map<number, { x: number; y: number; radius: number }[]>();
  /** One number per tile, for those just past the edge too. */
  const lowKey = (x: number, y: number) => (y - bounds.minY + 8) * 4096 + x - bounds.minX + 8;
  const keepClear = (x: number, y: number, radius: number) => {
    const name = lowKey(Math.round(x), Math.round(y));
    const there = lowAt.get(name);
    if (there) there.push({ x, y, radius });
    else lowAt.set(name, [{ x, y, radius }]);
  };
  for (const { x, y, scale } of water) keepClear(x, y, scale * WATER_RADIUS);
  // Join a castle to the actual bend of a neighbouring road. Only index
  // original stamps so a second city cannot extend another city's driveway.
  if (cities.length && road.length) {
    const lanes = new Map<number, Placement[]>();
    for (const stamp of road) {
      const key = lowKey(Math.floor(stamp.x) + bounds.minX, Math.floor(stamp.y) + bounds.minY);
      const lane = lanes.get(key);
      if (lane) lane.push(stamp);
      else lanes.set(key, [stamp]);
    }
    for (const { x, y } of cities) {
      if (!terrainAt(x, y) || isRiver(x, y) || isRoad(x, y)) continue;
      const gate = place('road', x - 0.12, y + CASTLE_DROP + 0.14);
      let nearest: Placement | undefined;
      let best = 1.6;
      for (const [dx, dy] of SIDES) {
        const tx = x + dx;
        const ty = y + dy;
        if (!isRoad(tx, ty) || bridgeAt(tx, ty) || isTaken(tx, ty)) continue;
        for (const point of lanes.get(lowKey(tx, ty)) ?? []) {
          const distance = Math.hypot(point.x - gate.x, point.y - gate.y);
          if (distance < best) {
            best = distance;
            nearest = point;
          }
        }
      }
      if (!nearest) continue;
      const steps = Math.ceil(best * 11);
      const access: Placement[] = [];
      for (let i = 0; i < steps; i++) {
        const t = i / steps;
        const px = gate.x + (nearest.x - gate.x) * t;
        const py = gate.y + (nearest.y - gate.y) * t + 0.32 * t * (1 - t);
        const wx = px + bounds.minX - 0.5;
        const wy = py + bounds.minY - 0.5;
        let wet = false;
        for (let row = Math.round(wy) - 1; row <= Math.round(wy) + 1; row++) {
          for (let col = Math.round(wx) - 1; col <= Math.round(wx) + 1; col++) {
            const bank = lowAt.get(lowKey(col, row));
            if (bank?.some((w) => Math.hypot(w.x - wx, w.y - wy) < w.radius + ROAD_RADIUS)) {
              wet = true;
            }
          }
        }
        if (wet) break;
        access.push({ sprite: 'road', x: px, y: py, scale: 0.72 + 0.14 * t });
      }
      if (access.length === steps) road.push(...access);
    }
  }

  for (const { x, y } of road) {
    keepClear(x + bounds.minX - 0.5, y + bounds.minY - 0.5, ROAD_RADIUS);
  }
  /** Whether a picture that takes up this much would cover water, a road or a castle. */
  const isClear = (x: number, y: number, { side, up, down }: Size) => {
    const column = Math.round(x);
    const row = Math.round(y);
    const across = side > 0.5 ? 2 : 1;
    const above = up > 0.8 ? 2 : 1;
    for (let tileY = row - above; tileY <= row + 1; tileY += 1) {
      for (let tileX = column - across; tileX <= column + across; tileX += 1) {
        if (
          isTaken(tileX, tileY) &&
          y > tileY &&
          y - up < tileY + CASTLE_FRONT &&
          Math.abs(x - tileX) < CASTLE_SIDE + side
        ) {
          return false;
        }
        const lows = lowAt.get(lowKey(tileX, tileY));
        if (!lows) continue;
        for (let index = 0; index < lows.length; index += 1) {
          const low = lows[index]!;
          const awayX = Math.max(0, Math.abs(low.x - x) - side);
          const awayY = Math.max(0, y - up - low.y, low.y - y - down);
          if (awayX * awayX + awayY * awayY < low.radius * low.radius) return false;
        }
      }
    }
    return true;
  };
  const stand = (sprite: SpriteName, x: number, y: number) => standing.push(place(sprite, x, y));

  const isWood = (x: number, y: number) =>
    !isTaken(x, y) && (terrainAt(x, y) ?? 'forest') === 'forest';
  /** The trees of a forest tile at the edge of the forest: one clump per quarter, thinner outside. */
  const plantEdge = (x: number, y: number) => {
    const planted: [number, number][] = [];
    const plant = (wood: Wood, atX: number, atY: number, pick: number) => {
      const { names, ...size } = WOODS[wood];
      if (!isClear(atX, atY, size)) return false;
      // Pushed off the water, two clumps may end in one place.
      if (planted.some(([a, b]) => Math.hypot(a - atX, b - atY) < 0.17)) return true;
      planted.push([atX, atY]);
      stand(names[Math.floor(pick * names.length)]!, atX, atY);
      return true;
    };
    /** From 0 to 1 along the edge of the forest: where it comes forward, and where it draws back. */
    const contour = (atX: number, atY: number) => {
      const wave = Math.sin(1.9 * atX + 1.7 * atY + 1.5 * placeNoise(atX, atY, 20));
      return Math.min(1, Math.max(0, 0.5 + 0.38 * wave + 0.6 * (placeNoise(atX, atY, 21) - 0.5)));
    };
    const openSides = SIDES.filter(([dx, dy]) => !isWood(x + dx, y + dy));
    // Alone or at the tip of the forest, its trees gather in the middle.
    if (openSides.length > 2) {
      plant('grove', x + (placeNoise(x, y, 26) - 0.5) * 0.16, y + 0.1, placeNoise(x, y, 27));
    }
    CORNERS.forEach(([sideX, sideY], quarter) => {
      const openX = !isWood(x + sideX, y);
      const openY = !isWood(x, y + sideY);
      const isCorner = openX && openY;
      const forward = contour(2 * x + (sideX + 1) / 2, 2 * y + (sideY + 1) / 2);
      // To the north, the trees behind the gap still show their tops in it.
      const isBack = openY && sideY < 0;
      if (forward < (isCorner ? 0.38 : isBack ? 0.25 : 0)) return;
      const reach = (isOpen: boolean) =>
        isCorner ? 0.04 + 0.22 * forward : isOpen ? 0.56 * forward - 0.13 : 0.25;
      const pick = placeNoise(x, y, 22 + quarter);
      const offX = sideX * reach(openX) + (openX ? 0 : 0.12 * (pick - 0.5));
      const offY = sideY * reach(openY) + (openY ? 0 : 0.12 * (pick - 0.5)) + 0.08;
      for (const wood of isCorner || forward < 0.26 ? (['copse'] as const) : (['grove', 'copse'] as const)) {
        for (const pull of [1, 0.6, 0.2, -0.3]) {
          for (const drop of [0, 0.14]) {
            if (plant(wood, x + offX * pull, y + offY * pull + drop, pick)) return;
          }
        }
      }
    });
    // A few trees outside the line, where there is only grass.
    openSides.forEach(([dx, dy], side) => {
      if (terrainAt(x + dx, y + dy) !== 'plains' || isTaken(x + dx, y + dy)) return;
      if (placeNoise(x, y, 40 + side) > 0.45) return;
      const along = (placeNoise(x, y, 44 + side) - 0.5) * 0.8;
      const out = 0.44 + 0.2 * placeNoise(x, y, 48 + side);
      plant(
        'copse',
        x + dx * out + (dx === 0 ? along : 0),
        y + dy * out + (dy === 0 ? along : 0) + 0.08,
        placeNoise(x, y, 52 + side),
      );
    });
    // Beside so much water that nothing fits, the tile still has to read as a forest.
    if (planted.length === 0) stand('copse_a', x, y + 0.16);
  };

  const isBlock = (x: number, y: number, terrain: WorldTile['terrain']) =>
    !isTaken(x, y) && (terrainAt(x, y) ?? terrain) === terrain;
  /** Inside a block of one terrain: more of it all around, but for the corners to the south. */
  const isInner = perTile(bounds, (x, y) => {
    const terrain = terrainAt(x, y);
    if (terrain !== 'hills' && terrain !== 'mountains') return false;
    if (isTaken(x, y)) return false;
    return AROUND.every(([dx, dy]) => (dy === 1 && dx !== 0) || isBlock(x + dx, y + dy, terrain));
  });
  /** The inner tiles that carry the tallest picture: never two side by side. */
  const isSummit = perTile(bounds, (x, y) => {
    if (!isInner(x, y)) return false;
    const rank = placeNoise(x, y, 60);
    return SIDES.every(
      ([dx, dy]) => !isInner(x + dx, y + dy) || placeNoise(x + dx, y + dy, 60) < rank,
    );
  });
  /** Hills and mountains: a few tall pictures inside a block, and smaller ones down to its edge. */
  const raise = (x: number, y: number, terrain: 'hills' | 'mountains') => {
    const kinds = RELIEF[terrain];
    const isHill = terrain === 'hills';
    const noise = (salt: number) => placeNoise(x, y, salt);
    const rise = (kind: Rise, atX: number, atY: number, scale: number, pick: number) => {
      const fits = isClear(atX, atY, {
        side: kind.side * scale,
        up: kind.up * scale,
        down: kind.down * scale,
      });
      if (!fits) return false;
      const sprite = kind.names[Math.floor(pick * kind.names.length)]!;
      standing.push({ ...place(sprite, atX, atY), scale });
      return true;
    };
    // Where four tiles of the block meet, so that its rows and columns close up.
    const isMeeting =
      isBlock(x + 1, y, terrain) && isBlock(x, y + 1, terrain) && isBlock(x + 1, y + 1, terrain);
    if (isMeeting && noise(90) < (isHill ? 0.4 : 0.75)) {
      const atX = x + 0.5 + (noise(91) - 0.5) * 0.5;
      const atY = y + 0.6 + (noise(92) - 0.5) * 0.5;
      rise(kinds.slope, atX, atY, 0.75 + 0.45 * noise(93), noise(94));
    }
    if (isSummit(x, y)) {
      const atX = x + (noise(61) - 0.5) * 0.5;
      const atY = y + 0.25 + (noise(62) - 0.5) * 0.4;
      if (rise(kinds.summit, atX, atY, 0.9 + 0.3 * noise(63), noise(64))) return;
    }
    const open = SIDES.filter(([dx, dy]) => !isBlock(x + dx, y + dy, terrain));
    const inner = isInner(x, y);
    // Drawn towards the block where its edge is, so that no side of it is a straight line.
    let pullX = 0;
    let pullY = 0;
    for (const [dx, dy] of open) {
      pullX -= dx * (0.05 + 0.2 * noise(65));
      pullY -= dy * (0.05 + 0.2 * noise(65));
    }
    const offX = pullX + (noise(66) - 0.5) * (inner ? 0.8 : 0.5);
    const offY = pullY + (noise(67) - 0.5) * (inner ? 0.75 : 0.45) + 0.12;
    const large = (inner ? 0.85 : 0.72) + (inner ? 0.45 : 0.4) * noise(68);
    let stands = false;
    for (const [shrink, near] of FITS) {
      const atY = y + 0.1 + (offY - 0.1) * near;
      stands = rise(kinds.slope, x + offX * near, atY, large * shrink, noise(69));
      if (stands) break;
    }
    // Smaller ones where the block ends, out of line with the tiles.
    open.forEach(([dx, dy], side) => {
      if (noise(70 + side) > 0.62) return;
      const along = (noise(74 + side) - 0.5) * 0.9;
      const out = 0.2 + 0.25 * noise(78 + side);
      const small = isHill ? 0.45 + 0.25 * noise(82 + side) : 0.7 + 0.5 * noise(82 + side);
      const atX = x + dx * out + (dx === 0 ? along : 0);
      const atY = y + dy * out + (dy === 0 ? along : 0) + 0.12;
      if (rise(kinds.foot, atX, atY, small, noise(86 + side))) stands = true;
    });
    // Between water and road the tile still has to read as what it is.
    if (!stands) {
      standing.push({ ...place(kinds.foot.names[0]!, x, y + 0.12), scale: isHill ? 0.6 : 0.9 });
    }
  };

  for (const { x, y, terrain } of tiles) {
    // Nothing grows through a castle.
    if (isTaken(x, y)) continue;
    const pick = placeNoise(x, y, 1);
    const jitterX = (placeNoise(x, y, 2) - 0.5) * 0.36;
    const jitterY = (placeNoise(x, y, 3) - 0.5) * 0.3;
    if (terrain === 'forest' && SIDES.some(([dx, dy]) => !isWood(x + dx, y + dy))) {
      plantEdge(x, y);
      continue;
    }
    if (
      (terrain === 'hills' || terrain === 'mountains') &&
      SIDES.some(([dx, dy]) => isKnown(x + dx, y + dy) && isBlock(x + dx, y + dy, terrain))
    ) {
      raise(x, y, terrain);
      continue;
    }
    const kinds =
      terrain === 'forest'
        ? FORESTS
        : terrain === 'hills' || terrain === 'mountains'
          ? RELIEF[terrain].alone.names
          : null;
    if (kinds) {
      // Away from the water beside it, which it would cover.
      const pushX = Number(isWet(x - 1, y)) - Number(isWet(x + 1, y));
      const atX = pushX === 0 ? x + jitterX : x + pushX * 0.2;
      const atY = isWet(x, y - 1) ? y + 0.2 : y + jitterY;
      stand(kinds[Math.floor(pick * kinds.length)]!, atX, atY);
    } else if (terrain === 'plains' && pick < TREES + ROCKS) {
      const isTree = pick < TREES;
      const [atX, atY] = [x + jitterX * 2, y + jitterY * 2];
      // A river that bends into this tile takes the place of what stood there.
      if (isClear(atX, atY, { side: 0.24, up: isTree ? 0.38 : 0.12, down: 0.12 })) {
        stand(isTree ? 'trees' : 'rocks', atX, atY);
      }
    } else if (terrain === 'river' && pick < REEDS) {
      const { x: midX, y: midY, scale } = bendAt(x, y);
      const outlets = outletsOf(x, y);
      const bank = SIDES.find(
        ([dx, dy]) => isKnown(x + dx, y + dy) && !outlets.some(([a, b]) => a === dx || b === dy),
      );
      if (bank) {
        const out = scale * WATER_RADIUS + 0.05;
        stand(pick < REEDS / 2 ? 'reeds_a' : 'reeds_b', midX + bank[0] * out, midY + bank[1] * out);
      }
    }
  }

  const playerTag = playerAllianceTag(input.cities);
  for (const city of cities) {
    standing.push(place(CASTLES[castleMarker(city, playerTag)], city.x, city.y + CASTLE_DROP));
  }

  return {
    ground: [
      ...patches,
      ...shore.map(({ x, y, scale }) => ({ ...place('shore', x, y), scale })),
      ...water.map(({ x, y, scale }) => ({ ...place('water', x, y), scale })),
      ...road,
    ],
    standing: standing.sort((a, b) => a.y - b.y || a.x - b.x),
  };
}

/** Where a picture is drawn, in tiles. */
export function spriteRect(
  { x, y, scale = 1 }: Placement,
  sprite: Sprite,
): { x: number; y: number; width: number; height: number } {
  const width = sprite.tiles * scale;
  const height = (width * sprite.height) / sprite.width;
  return { x: x - width / 2, y: y - height * sprite.foot, width, height };
}
