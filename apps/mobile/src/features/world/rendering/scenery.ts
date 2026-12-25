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
  | 'trees'
  | 'rocks'
  | 'castle_player'
  | 'castle_ally'
  | 'castle_other';

/** A picture and the point of the map its foot is on. */
export type Placement = { sprite: SpriteName; x: number; y: number };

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
const ROAD_STEPS = 8;
/** How far the road strays from the middle of a tile, and of the edge between two. */
const ROAD_STRAY = 0.16;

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

/** The neighbours that make one line of a tile: up, right, down and left first, then the corners. */
const SIDES = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;
const CORNERS = [
  [1, 1],
  [-1, 1],
] as const;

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
  const water: [number, number][] = [];
  const road: Placement[] = [];
  const standing: Placement[] = [];

  // A road that cuts a river lies across it: the water goes on under the road.
  const isRiver = (x: number, y: number) => terrainAt.get(key(x, y)) === 'river';
  const isFord = (x: number, y: number) =>
    terrainAt.get(key(x, y)) === 'road' &&
    ((isRiver(x - 1, y) && isRiver(x + 1, y)) || (isRiver(x, y - 1) && isRiver(x, y + 1)));
  const isWet = (x: number, y: number) => isRiver(x, y) || isFord(x, y);
  const isRoad = (x: number, y: number) => terrainAt.get(key(x, y)) === 'road';

  for (const { x, y, terrain } of tiles) {
    const patch = PATCHES[terrain];
    if (patch) patches.push(place(patch, x, y));

    if (isWet(x, y)) {
      water.push([x, y]);
      for (const [dx, dy] of [SIDES[1], SIDES[2]]) {
        if (isWet(x + dx, y + dy)) water.push([x + dx / 2, y + dy / 2]);
      }
      // A river that steps to the next row by a corner is still one river.
      for (const [dx, dy] of CORNERS) {
        if (!isWet(x + dx, y + dy) || isWet(x + dx, y) || isWet(x, y + dy)) continue;
        for (const share of [0.25, 0.5, 0.75]) water.push([x + dx * share, y + dy * share]);
      }
    }

    if (terrain === 'road') {
      const middleX = x + stray(x, y, 4);
      const middleY = y + stray(x, y, 5);
      road.push(place('road', middleX, middleY));
      for (const [dx, dy] of SIDES) {
        if (!isRoad(x + dx, y + dy)) continue;
        // Both tiles of an edge name it the same way, so their arms meet there.
        const across = stray(2 * x + dx, 2 * y + dy, 6);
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

    // Nothing grows through a castle.
    if (cityAt.has(key(x, y))) continue;
    const pick = placeNoise(x, y, 1);
    const jitterX = (placeNoise(x, y, 2) - 0.5) * 0.36;
    const jitterY = (placeNoise(x, y, 3) - 0.5) * 0.3;
    const kinds = STANDING[terrain];
    if (kinds) {
      standing.push(place(kinds[Math.floor(pick * kinds.length)]!, x + jitterX, y + jitterY));
    } else if (terrain === 'plains' && pick < TREES + ROCKS) {
      standing.push(place(pick < TREES ? 'trees' : 'rocks', x + jitterX * 2, y + jitterY * 2));
    }
  }

  const playerTag = playerAllianceTag(input.cities);
  for (const city of cities) {
    standing.push(place(CASTLES[castleMarker(city, playerTag)], city.x, city.y + CASTLE_DROP));
  }

  return {
    ground: [
      ...patches,
      ...water.map(([x, y]) => place('shore', x, y)),
      ...water.map(([x, y]) => place('water', x, y)),
      ...road,
    ],
    standing: standing.sort((a, b) => a.y - b.y || a.x - b.x),
  };
}

/** Where a picture is drawn, in tiles. */
export function spriteRect(
  { x, y }: Placement,
  sprite: Sprite,
): { x: number; y: number; width: number; height: number } {
  const height = (sprite.tiles * sprite.height) / sprite.width;
  return { x: x - sprite.tiles / 2, y: y - height * sprite.foot, width: sprite.tiles, height };
}
