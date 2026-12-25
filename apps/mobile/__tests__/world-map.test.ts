import type { WorldTile } from '@castleroyale/contracts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const mockStorage = new Map<string, string>();

jest.mock('react-native-mmkv', () => ({
  createMMKV: () => ({
    getString: (key: string) => mockStorage.get(key),
    set: (key: string, value: string) => mockStorage.set(key, value),
    remove: (key: string) => mockStorage.delete(key),
  }),
}));

import { cullTiles, expandBounds } from '../src/features/world/rendering/cull';
import { groupTileBatches } from '../src/features/world/rendering/batches';
import { lodForTileSize } from '../src/features/world/rendering/lod';
import { applyTileDelta } from '../src/features/world/rendering/delta';
import {
  buildMapDrawCommands,
  type MapDrawCommand,
  type MapMarker,
} from '../src/features/world/rendering/commands';
import {
  addCastleFigure,
  CASTLE_BLEED,
  castleMarker,
  playerAllianceTag,
} from '../src/features/world/rendering/castle';
import {
  readWorldRegion,
  worldRegionCacheKey,
  writeWorldRegion,
} from '../src/features/world/data/WorldRegionCache';
import { viewportQueryKey } from '../src/features/world/data/useWorldViewport';
import type { WorldViewport } from '@castleroyale/contracts';
import {
  clampZoom,
  MAX_MAP_ZOOM,
  MIN_MAP_ZOOM,
  useCameraStore,
} from '../src/features/world/state/cameraStore';

const tiles: WorldTile[] = [
  { id: '01H00000000000000000000000', region_id: '01H00000000000000000000001', x: 0, y: 0, terrain: 'plains' },
  { id: '01H00000000000000000000002', region_id: '01H00000000000000000000001', x: 1, y: 0, terrain: 'forest' },
  { id: '01H00000000000000000000003', region_id: '01H00000000000000000000001', x: 2, y: 0, terrain: 'hills' },
];

function isMarkerCommand(
  command: MapDrawCommand,
): command is Extract<MapDrawCommand, { kind: 'marker' }> {
  return command.kind === 'marker';
}

function isTerrainCommand(
  command: MapDrawCommand,
): command is Extract<MapDrawCommand, { kind: 'terrain' }> {
  return command.kind === 'terrain';
}

describe('world map camera and culling', () => {
  it('keeps map entities inside one batched Skia canvas', () => {
    const source = readFileSync(
      join(__dirname, '../src/features/world/components/MapCanvas.tsx'),
      'utf8',
    );

    expect(source.match(/<Canvas/g)).toHaveLength(1);
    expect(source).not.toContain('<Rect');
    expect(source).not.toMatch(/<\/?(Tile|Marker|Terrain)/);
    expect(source).not.toContain('terrainTiles.map');
    expect(source).not.toContain('cities.map');
    expect(source).not.toContain('<Circle');
    expect(source).not.toContain('<Path');
    expect(source).not.toMatch(/\.map\([^)]*\)\s*=>\s*\(?\s*</);
    expect(source.match(/<Picture/g)).toHaveLength(1);
    expect(source).toContain('lodForTileSize');
  });

  it('expands bounds by a whole-screen margin and culls outside tiles', () => {
    const bounds = expandBounds({ minX: 0, maxX: 1, minY: 0, maxY: 0 }, 1);

    expect(bounds).toEqual({ minX: -1, maxX: 2, minY: -1, maxY: 1 });
    expect(cullTiles(tiles, bounds).map((tile) => tile.x)).toEqual([0, 1, 2]);
  });

  it('clamps zoom to the camera limits', () => {
    expect(clampZoom(0)).toBe(MIN_MAP_ZOOM);
    expect(clampZoom(99)).toBe(MAX_MAP_ZOOM);
  });

  it('selects the documented LOD tiers and stable terrain batches', () => {
    expect(lodForTileSize(16)).toBe('far');
    expect(lodForTileSize(44)).toBe('mid');
    expect(lodForTileSize(44 * MIN_MAP_ZOOM)).toBe('mid');
    expect(lodForTileSize(44 * 3)).toBe('near');
    expect(groupTileBatches([tiles[1]!, tiles[0]!, tiles[2]!]).map((batch) => batch.terrain)).toEqual([
      'forest',
      'hills',
      'plains',
    ]);
  });

  it('resets camera to the player coordinate and clears stale selection', () => {
    useCameraStore.getState().selectCoordinate(4, 5);
    useCameraStore.getState().setCamera(8, 9, MAX_MAP_ZOOM);
    useCameraStore.getState().resetTo(2, 3);

    expect(useCameraStore.getState()).toMatchObject({
      centerX: 2,
      centerY: 3,
      zoom: 1,
      selectedX: null,
      selectedY: null,
    });
  });

  it('namespaces cached regions by world and applies coordinate deltas', () => {
    const viewport = {
      world: { id: 'world-1' },
      tiles,
    } as unknown as WorldViewport;

    writeWorldRegion('world-1', 0, 0, viewport);
    expect(readWorldRegion('world-1', 0, 0)).toEqual(viewport);
    expect(readWorldRegion('world-2', 0, 0)).toBeNull();
    expect(worldRegionCacheKey('world-1', 0, 0)).toContain('world:world-1:region:0:0');
    expect(viewportQueryKey({ minX: 0, maxX: 1, minY: 0, maxY: 1 }, 'world-1')).toEqual([
      'game',
      'world',
      'world-1',
      'viewport',
      0,
      1,
      0,
      1,
    ]);
    const replacement: WorldTile = {
      id: '01H00000000000000000000000',
      region_id: '01H00000000000000000000001',
      x: 0,
      y: 0,
      terrain: 'forest',
    };
    expect(applyTileDelta(tiles, [replacement])[0]?.terrain).toBe('forest');
  });

  it('processes a 4,096-tile fixture efficiently and bounds commands by visible batches', () => {
    const fixtureTiles: WorldTile[] = [];
    const terrains: WorldTile['terrain'][] = ['plains', 'forest', 'hills', 'mountains', 'river', 'road'];
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        fixtureTiles.push({
          id: `tile-${x}-${y}`,
          region_id: 'region-1',
          x,
          y,
          terrain: terrains[(x + y) % terrains.length]!,
        });
      }
    }

    const start = performance.now();
    const bounds = { minX: 10, maxX: 20, minY: 10, maxY: 20 };
    const visible = cullTiles(fixtureTiles, bounds);
    const batches = groupTileBatches(visible);
    const duration = performance.now() - start;

    expect(duration).toBeLessThan(50);
    expect(visible.length).toBe(121);
    expect(batches.length).toBeLessThanOrEqual(terrains.length);
  });
});

describe('map draw commands', () => {
  const markers: MapMarker[] = [
    { x: 0, y: 0, is_player_city: true },
    { x: 1, y: 0, is_player_city: false },
    { x: 2, y: 0, is_player_city: false },
    { x: 50, y: 50, is_player_city: false },
  ];
  const bounds = { minX: 0, maxX: 2, minY: 0, maxY: 0 };
  const tileSize = 24;

  it('draws only the player city dot at the far LOD and never the out-of-bounds marker', () => {
    for (const lod of ['far', 'mid', 'near'] as const) {
      const points = buildMapDrawCommands({ tiles, markers, bounds, tileSize, lod })
        .filter(isMarkerCommand)
        .flatMap((command) => command.points);
      expect(points.some((point) => point.cx === 1212 && point.cy === 1212)).toBe(false);
    }

    const farCommands = buildMapDrawCommands({ tiles, markers, bounds, tileSize, lod: 'far' }).filter(
      isMarkerCommand,
    );
    const cityCommands = farCommands.filter((command) => command.marker === 'city');
    const playerCommands = farCommands.filter((command) => command.marker === 'player');

    expect(cityCommands).toHaveLength(0);
    expect(playerCommands).toHaveLength(1);
    expect(playerCommands[0]).toMatchObject({ shape: 'dot', points: [{ cx: 12, cy: 12, r: 6 }] });
  });

  it('batches every other city into one dot command and the player into one disc at the mid LOD', () => {
    const midCommands = buildMapDrawCommands({ tiles, markers, bounds, tileSize, lod: 'mid' }).filter(
      isMarkerCommand,
    );
    const cityCommands = midCommands.filter((command) => command.marker === 'city');
    const playerCommands = midCommands.filter((command) => command.marker === 'player');

    expect(cityCommands).toHaveLength(1);
    expect(cityCommands[0]).toMatchObject({ shape: 'dot' });
    expect(cityCommands[0]?.points).toHaveLength(2);
    expect(playerCommands).toHaveLength(1);
    expect(playerCommands[0]).toMatchObject({ shape: 'disc' });
    expect(playerCommands[0]?.points).toHaveLength(1);
  });

  it('draws the cities of the player\'s alliance apart, after the others and under the player', () => {
    const allied = [
      { ...markers[0]!, alliance_tag: 'AUR' },
      { ...markers[1]!, alliance_tag: 'AUR' },
      { ...markers[2]!, alliance_tag: 'LOBO' },
    ];
    const kinds = buildMapDrawCommands({ tiles, markers: allied, bounds, tileSize, lod: 'mid' })
      .filter(isMarkerCommand)
      .map((command) => [command.marker, command.points.length]);
    expect(kinds).toEqual([['city', 1], ['ally', 1], ['player', 1]]);
  });

  it.each([
    ['the same tag', 'AUR', 'AUR', 'ally'],
    ['another tag', 'AUR', 'LOBO', 'city'],
    ['no alliance', 'AUR', null, 'city'],
    ['no tag field', 'AUR', undefined, 'city'],
    ['a player with no alliance', null, 'AUR', 'city'],
    ['neither with one', null, null, 'city'],
    ['a server that sends no tags', undefined, undefined, 'city'],
  ])('marks a city with %s', (_case, own, theirs, marker) => {
    const tagged = (is_player_city: boolean, tag?: string | null) => ({
      is_player_city,
      ...(tag !== undefined && { alliance_tag: tag }),
    });
    const [yours, other] = [tagged(true, own), tagged(false, theirs)];
    const tag = playerAllianceTag([other, yours]);
    expect(castleMarker(other, tag)).toBe(marker);
    expect(castleMarker(yours, tag)).toBe('player');
  });

  it('gives an ally two flags, inside the room a castle has around its tile', () => {
    const draw = (marker: 'player' | 'ally' | 'city') => {
      const points: [number, number][] = [];
      const add = (x: number, y: number) => points.push([x, y]);
      addCastleFigure(
        { moveTo: add, lineTo: add, quadTo: () => 0, close: () => 0 },
        marker,
        { x: 0, y: 0, width: 1, height: 1 },
      );
      return points;
    };
    // Above every tower: only what tells the castles apart.
    const flags = draw('ally').filter(([, y]) => y < 0.4);
    expect(flags.filter(([x]) => x < 0.5)).toHaveLength(flags.length / 2);
    expect(draw('city').filter(([x, y]) => x < 0.5 && y < 0.4)).toHaveLength(0);
    for (const [x, y] of draw('ally')) {
      // Half of the edge, which is a tenth of the tile, stays within the tile.
      expect(Math.min(x, 1 - x, y, 1 - y)).toBeGreaterThanOrEqual(0.05 - CASTLE_BLEED);
    }
  });

  it('draws the same cities at the near LOD, with nothing around them', () => {
    const at = (lod: 'mid' | 'near') => buildMapDrawCommands({ tiles, markers, bounds, tileSize, lod });
    expect(at('near')).toEqual(at('mid'));
  });

  it('is deterministic and keeps terrain batches in sorted terrain order', () => {
    const first = buildMapDrawCommands({ tiles, markers, bounds, tileSize, lod: 'near' });
    const second = buildMapDrawCommands({ tiles, markers, bounds, tileSize, lod: 'near' });

    expect(JSON.stringify(first)).toEqual(JSON.stringify(second));

    const terrainOrder = first.filter(isTerrainCommand).map((command) => command.terrain);
    expect(terrainOrder).toEqual(['forest', 'hills', 'plains']);
  });
});
