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

const STANDING: Partial<Record<WorldTile['terrain'], readonly SpriteName[]>> = {
  forest: ['forest_a', 'forest_b', 'forest_c'],
  hills: ['hills_a', 'hills_b'],
  mountains: ['mountains_a', 'mountains_b'],
};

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
/** How far the road strays from the middle of a tile, and of the edge between two. */
const ROAD_STRAY = 0.16;

/** Stamps of water from one edge of a tile to another. */
const RIVER_STEPS = 6;
/** How far the river strays from the middle of its tiles, in slow bends and tile by tile. */
const RIVER_BEND = 0.27;
const RIVER_STRAY = 0.07;
/** Reaches the corners of a tile, for one with water all around. */
const OPEN_WATER = 1.65;
/** How far a corner of the river is cut, towards the inside. */
const RIVER_CUT = 0.22;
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

/** What the trees of a picture take up around its foot, in tiles. */
const WOODS = {
  grove: { names: ['grove_a', 'grove_b', 'grove_c'], side: 0.4, up: 0.78, down: 0.32 },
  copse: { names: ['copse_a', 'copse_b', 'copse_c'], side: 0.26, up: 0.55, down: 0.19 },
} as const;
type Wood = keyof typeof WOODS;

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

const stray = (x: number, y: number, salt: number) =>
  (placeNoise(x, y, salt) - 0.5) * 2 * ROAD_STRAY;

const key = (x: number, y: number) => `${x}:${y}`;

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

/** A point of the river, and how wide it is there. */
type RiverPoint = { x: number; y: number; scale: number };

const between = (a: RiverPoint, b: RiverPoint): RiverPoint => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
  scale: (a.scale + b.scale) / 2,
});

/** `share` of the way from `a` to `c`, bent towards `b`. */
function onCurve(a: RiverPoint, b: RiverPoint, c: RiverPoint, share: number): RiverPoint {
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
  const terrainAt = new Map(tiles.map((tile) => [key(tile.x, tile.y), tile.terrain]));
  const cityAt = new Set(cities.map((city) => key(city.x, city.y)));
  const place = (sprite: SpriteName, x: number, y: number): Placement => ({
    sprite,
    x: x - bounds.minX + 0.5,
    y: y - bounds.minY + 0.5,
  });

  const patches: Placement[] = [];
  const water: RiverPoint[] = [];
  const shore: RiverPoint[] = [];
  const road: Placement[] = [];
  const standing: Placement[] = [];

  const isRiver = (x: number, y: number) => terrainAt.get(key(x, y)) === 'river';
  const isRoad = (x: number, y: number) => terrainAt.get(key(x, y)) === 'road';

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
  const bridgeAt = (x: number, y: number): Direction | null => {
    if (!isRoad(x, y)) return null;
    if (isCrossing(x, y, SOUTH)) return SOUTH;
    return isCrossing(x, y, EAST) ? EAST : null;
  };
  // The water goes on under the bridge.
  const isWet = (x: number, y: number) => isRiver(x, y) || bridgeAt(x, y) !== null;

  const isKnown = (x: number, y: number) => terrainAt.has(key(x, y));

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
  const flows = (x: number, y: number) => goesOn(isWet, x, y);

  /** The tiles this one shares its water with. A corner only joins what no side does. */
  const outletsOf = (x: number, y: number): Direction[] => {
    const outlets: Direction[] = [
      ...SIDES.filter(([dx, dy]) => flows(x + dx, y + dy)),
      ...CORNERS.filter(
        ([dx, dy]) => isWet(x + dx, y + dy) && !isWet(x + dx, y) && !isWet(x, y + dy),
      ),
    ];
    // At the end of the loaded map there is always a way out, never the end of a river.
    const exit = outlets.length < 2 && SIDES.find(([dx, dy]) => !isKnown(x + dx, y + dy));
    return exit ? [...outlets, exit] : outlets;
  };
  /** The point that pulls the river as it passes a tile. The curve only comes near it. */
  const bendAt = (x: number, y: number): RiverPoint => {
    if (bridgeAt(x, y)) return { x, y, scale: RIVER_AT_BRIDGE };
    const isWide = CORNERS.some(
      ([dx, dy]) => isWet(x + dx, y) && isWet(x, y + dy) && isWet(x + dx, y + dy),
    );
    // A step or a corner is cut short, so that a flight of steps makes a slanted river.
    const [first, second] = isKnown(x, y) ? outletsOf(x, y) : [];
    const turns = first && second && (first[0] !== -second[0] || first[1] !== -second[1]);
    const sway = turns ? 0.35 : isWide ? 1.1 : 1;
    const cut = isWide ? RIVER_CUT / 2 : RIVER_CUT;
    const wave = (along: number, across: number, salt: number) =>
      sway *
      (RIVER_BEND * Math.sin(1.15 * along + 0.5 * across + 1.8 * placeNoise(x, y, salt)) +
        RIVER_STRAY * (placeNoise(x, y, salt + 1) * 2 - 1));
    return {
      x: x + wave(y, x, 7) + (turns ? cut * (first[0] + second[0]) : 0),
      y: y + wave(x, y, 9) + (turns ? cut * (first[1] + second[1]) : 0),
      scale: RIVER_NARROW + RIVER_VARIES * (isWide ? 1 : placeNoise(x, y, 11)),
    };
  };
  /** One stamp of water with its bank. Each strays a little, so the bank is never even. */
  const pour = (point: RiverPoint, salt: number) => {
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

  for (const { x, y, terrain } of tiles) {
    const patch = PATCHES[terrain];
    if (patch) patches.push(place(patch, x, y));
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
      const middleX = x + stray(x, y, 4);
      const middleY = y + stray(x, y, 5);
      road.push(place('road', middleX, middleY));
      for (const [dx, dy] of SIDES) {
        if (!goesOn(isRoad, x + dx, y + dy)) continue;
        // Both tiles of an edge name it the same way, so their arms meet there.
        // A bridge is in the middle of its tile, and so is the road that reaches it.
        const across = bridgeAt(x + dx, y + dy) ? 0 : stray(2 * x + dx, 2 * y + dy, 6);
        const edgeX = x + dx / 2 + (dx === 0 ? across : 0);
        const edgeY = y + dy / 2 + (dy === 0 ? across : 0);
        for (let step = 1; step <= ROAD_STEPS; step += 1) {
          const along = step / ROAD_STEPS;
          // Straight where it passes the middle and the edge, so the arms join without a corner.
          const eased = along * along * (3 - 2 * along);
          road.push(
            place(
              'road',
              middleX + (edgeX - middleX) * (dx === 0 ? eased : along),
              middleY + (edgeY - middleY) * (dy === 0 ? eased : along),
            ),
          );
        }
      }
    }

  }

  // Water and road by tile, for what grows beside them to keep off.
  const lowAt = new Map<string, { x: number; y: number; radius: number }[]>();
  const keepClear = (x: number, y: number, radius: number) => {
    const name = key(Math.round(x), Math.round(y));
    const there = lowAt.get(name);
    if (there) there.push({ x, y, radius });
    else lowAt.set(name, [{ x, y, radius }]);
  };
  for (const { x, y, scale } of water) keepClear(x, y, scale * WATER_RADIUS);
  for (const { x, y } of road) {
    keepClear(x + bounds.minX - 0.5, y + bounds.minY - 0.5, ROAD_RADIUS);
  }
  /** Whether a picture that takes up this much would cover water, a road or a castle. */
  const isClear = (
    x: number,
    y: number,
    { side, up, down }: { side: number; up: number; down: number },
  ) => {
    const [column, row] = [Math.round(x), Math.round(y)];
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const [tileX, tileY] = [column + dx, row + dy];
        if (
          cityAt.has(key(tileX, tileY)) &&
          y > tileY &&
          y - up < tileY + CASTLE_FRONT &&
          Math.abs(x - tileX) < CASTLE_SIDE + side
        ) {
          return false;
        }
        for (const low of lowAt.get(key(tileX, tileY)) ?? []) {
          const awayX = Math.max(0, Math.abs(low.x - x) - side);
          const awayY = Math.max(0, y - up - low.y, low.y - y - down);
          if (awayX ** 2 + awayY ** 2 < low.radius ** 2) return false;
        }
      }
    }
    return true;
  };
  const stand = (sprite: SpriteName, x: number, y: number) => standing.push(place(sprite, x, y));

  const isWood = (x: number, y: number) =>
    !cityAt.has(key(x, y)) && (terrainAt.get(key(x, y)) ?? 'forest') === 'forest';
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
      plant('grove', x + stray(x, y, 26) / 2, y + 0.1, placeNoise(x, y, 27));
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
      if (terrainAt.get(key(x + dx, y + dy)) !== 'plains' || cityAt.has(key(x + dx, y + dy))) return;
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

  for (const { x, y, terrain } of tiles) {
    // Nothing grows through a castle.
    if (cityAt.has(key(x, y))) continue;
    const pick = placeNoise(x, y, 1);
    const jitterX = (placeNoise(x, y, 2) - 0.5) * 0.36;
    const jitterY = (placeNoise(x, y, 3) - 0.5) * 0.3;
    if (terrain === 'forest' && SIDES.some(([dx, dy]) => !isWood(x + dx, y + dy))) {
      plantEdge(x, y);
      continue;
    }
    const kinds = STANDING[terrain];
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
